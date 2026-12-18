-- =============================================================================
-- PandaPay — Migración 0011: RPCs Transaccionales para Órdenes, QR Individuales y Validación Atómica
-- =============================================================================

-- 1. Crear orden pendiente reservando cupo de preventas atómicamente (precios siempre desde BD)
CREATE OR REPLACE FUNCTION public.create_order_with_stock_reservation(
  p_venue_id uuid,
  p_buyer_id uuid,
  p_idempotency_key text,
  p_items jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing_order record;
  v_venue_status public.venue_status_enum;
  v_pay_settings record;
  v_order_id uuid;
  v_gross_cents integer := 0;
  v_item jsonb;
  v_item_type public.item_type_enum;
  v_item_ref_id uuid;
  v_qty integer;
  v_product record;
  v_batch record;
  v_window_label text;
BEGIN
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'El carrito está vacío.';
  END IF;

  -- Idempotencia por clave de orden
  SELECT id, gross_amount_cents, payment_mode_snapshot, status
  INTO v_existing_order
  FROM public.orders
  WHERE idempotency_key = p_idempotency_key;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'order_id', v_existing_order.id,
      'gross_amount_cents', v_existing_order.gross_amount_cents,
      'payment_mode_snapshot', v_existing_order.payment_mode_snapshot,
      'status', v_existing_order.status,
      'already_exists', true
    );
  END IF;

  SELECT status INTO v_venue_status
  FROM public.venues
  WHERE id = p_venue_id
  FOR SHARE;

  IF NOT FOUND OR v_venue_status <> 'active' THEN
    RAISE EXCEPTION 'El boliche no está disponible en este momento.';
  END IF;

  SELECT * INTO v_pay_settings
  FROM public.venue_payment_settings
  WHERE venue_id = p_venue_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El boliche no tiene configuración de cobro activa.';
  END IF;

  IF v_pay_settings.active_mode = 'split' THEN
    IF NOT v_pay_settings.split_enabled
       OR v_pay_settings.mp_split_consent_status <> 'active'
       OR v_pay_settings.mp_collector_id IS NULL THEN
      RAISE EXCEPTION 'El boliche aún no completó su vinculación Split Consent de Mercado Pago.';
    END IF;
  ELSIF NOT v_pay_settings.centralized_enabled THEN
    RAISE EXCEPTION 'El boliche no tiene modalidades de cobro habilitadas.';
  END IF;

  INSERT INTO public.orders (
    venue_id,
    buyer_id,
    payment_mode_snapshot,
    gross_amount_cents,
    status,
    idempotency_key,
    expires_at
  )
  VALUES (
    p_venue_id,
    p_buyer_id,
    v_pay_settings.active_mode,
    0,
    'pending',
    p_idempotency_key,
    now() + interval '15 minutes'
  )
  RETURNING id INTO v_order_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_item_type := (v_item ->> 'item_type')::public.item_type_enum;
    v_item_ref_id := (v_item ->> 'item_ref_id')::uuid;
    v_qty := (v_item ->> 'quantity')::integer;

    IF v_qty IS NULL OR v_qty <= 0 OR v_qty > 50 THEN
      RAISE EXCEPTION 'Cantidad inválida por ítem (1 a 50).';
    END IF;

    IF v_item_type = 'product' THEN
      SELECT id, name, price_cents, is_available
      INTO v_product
      FROM public.products
      WHERE id = v_item_ref_id AND venue_id = p_venue_id;

      IF NOT FOUND OR NOT v_product.is_available THEN
        RAISE EXCEPTION 'Una consumición seleccionada ya no está disponible.';
      END IF;

      INSERT INTO public.order_items (
        venue_id,
        order_id,
        item_type,
        item_ref_id,
        snapshot_name,
        unit_price_cents,
        quantity_purchased
      )
      VALUES (
        p_venue_id,
        v_order_id,
        'product',
        v_product.id,
        v_product.name,
        v_product.price_cents,
        v_qty
      );

      v_gross_cents := v_gross_cents + (v_product.price_cents * v_qty);

    ELSIF v_item_type = 'ticket' THEN
      SELECT
        pb.id,
        pb.name AS batch_name,
        pb.price_cents,
        pb.stock_total,
        pb.stock_reserved,
        pb.stock_sold,
        pb.starts_at,
        pb.ends_at,
        pb.is_active AS batch_active,
        tt.name AS ticket_name,
        tt.entry_valid_from,
        tt.entry_valid_until,
        tt.is_active AS ticket_active,
        e.event_date,
        e.status AS event_status
      INTO v_batch
      FROM public.presale_batches pb
      JOIN public.ticket_types tt ON tt.id = pb.ticket_type_id
      JOIN public.events e ON e.id = tt.event_id
      WHERE pb.id = v_item_ref_id AND pb.venue_id = p_venue_id
      FOR UPDATE OF pb;

      IF NOT FOUND OR NOT v_batch.batch_active OR NOT v_batch.ticket_active THEN
        RAISE EXCEPTION 'La tanda de entrada seleccionada no está disponible.';
      END IF;

      IF v_batch.event_status <> 'published' THEN
        RAISE EXCEPTION 'El evento seleccionado no se encuentra publicado para la venta.';
      END IF;

      IF now() < v_batch.starts_at OR now() > v_batch.ends_at THEN
        RAISE EXCEPTION 'La tanda "%" está fuera de su ventana de vigencia.', v_batch.batch_name;
      END IF;

      IF (v_batch.stock_reserved + v_batch.stock_sold + v_qty) > v_batch.stock_total THEN
        RAISE EXCEPTION 'Sin cupo suficiente en "%" (disponible: %).',
          v_batch.batch_name,
          GREATEST(0, v_batch.stock_total - v_batch.stock_reserved - v_batch.stock_sold);
      END IF;

      UPDATE public.presale_batches
      SET stock_reserved = stock_reserved + v_qty
      WHERE id = v_batch.id;

      v_window_label :=
        to_char(v_batch.entry_valid_from AT TIME ZONE 'America/Argentina/Buenos_Aires', 'HH24:MI')
        || ' - ' ||
        to_char(v_batch.entry_valid_until AT TIME ZONE 'America/Argentina/Buenos_Aires', 'HH24:MI');

      INSERT INTO public.order_items (
        venue_id,
        order_id,
        item_type,
        item_ref_id,
        event_date_snapshot,
        entry_window_snapshot,
        snapshot_name,
        unit_price_cents,
        quantity_purchased
      )
      VALUES (
        p_venue_id,
        v_order_id,
        'ticket',
        v_batch.id,
        v_batch.event_date,
        v_window_label,
        v_batch.ticket_name || ' • ' || v_batch.batch_name,
        v_batch.price_cents,
        v_qty
      );

      v_gross_cents := v_gross_cents + (v_batch.price_cents * v_qty);
    END IF;
  END LOOP;

  UPDATE public.orders
  SET gross_amount_cents = v_gross_cents
  WHERE id = v_order_id;

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'gross_amount_cents', v_gross_cents,
    'payment_mode_snapshot', v_pay_settings.active_mode,
    'status', 'pending',
    'already_exists', false
  );
END;
$$;

-- 2. Liberar reservas expiradas de órdenes pendientes
CREATE OR REPLACE FUNCTION public.release_expired_order_reservations()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order record;
  v_item record;
  v_released integer := 0;
BEGIN
  FOR v_order IN
    SELECT id
    FROM public.orders
    WHERE status = 'pending' AND expires_at < now()
    FOR UPDATE SKIP LOCKED
  LOOP
    FOR v_item IN
      SELECT item_ref_id, quantity_purchased
      FROM public.order_items
      WHERE order_id = v_order.id AND item_type = 'ticket'
    LOOP
      UPDATE public.presale_batches
      SET stock_reserved = GREATEST(0, stock_reserved - v_item.quantity_purchased)
      WHERE id = v_item.item_ref_id;
    END LOOP;

    UPDATE public.orders
    SET status = 'expired'
    WHERE id = v_order.id;

    v_released := v_released + 1;
  END LOOP;

  RETURN v_released;
END;
$$;

-- 3. Confirmar pago e emitir exactamente 1 QR individual por unidad comprada (idempotente)
CREATE OR REPLACE FUNCTION public.confirm_order_payment_and_emit_qrs(
  p_order_id uuid,
  p_mp_payment_id text,
  p_mp_fee_cents integer,
  p_mp_charges_cents integer,
  p_platform_fee_cents integer,
  p_net_venue_cents integer,
  p_mp_raw_snapshot jsonb,
  p_qr_rows jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order record;
  v_item record;
  v_batch record;
  v_qr_row jsonb;
  v_qr_count integer := 0;
  v_expected_total integer := 0;
  v_item_qr_count integer;
  v_settlement_status public.settlement_status_enum;
BEGIN
  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Orden % no encontrada.', p_order_id;
  END IF;

  IF v_order.status = 'paid' THEN
    SELECT count(*) INTO v_qr_count
    FROM public.qr_passes
    WHERE order_id = p_order_id;

    RETURN jsonb_build_object(
      'ok', true,
      'already_paid', true,
      'order_id', p_order_id,
      'qr_count', v_qr_count
    );
  END IF;

  IF v_order.status NOT IN ('pending', 'expired') THEN
    RAISE EXCEPTION 'La orden % no puede confirmarse desde estado %.', p_order_id, v_order.status;
  END IF;

  -- Consolidar stock vendido en tandas de preventa
  FOR v_item IN
    SELECT *
    FROM public.order_items
    WHERE order_id = p_order_id
  LOOP
    v_expected_total := v_expected_total + v_item.quantity_purchased;

    IF v_item.item_type = 'ticket' THEN
      SELECT * INTO v_batch
      FROM public.presale_batches
      WHERE id = v_item.item_ref_id
      FOR UPDATE;

      IF FOUND THEN
        IF v_order.status = 'pending' THEN
          UPDATE public.presale_batches
          SET stock_reserved = GREATEST(0, stock_reserved - v_item.quantity_purchased),
              stock_sold = stock_sold + v_item.quantity_purchased
          WHERE id = v_batch.id;
        ELSE
          IF (v_batch.stock_reserved + v_batch.stock_sold + v_item.quantity_purchased) > v_batch.stock_total THEN
            RAISE EXCEPTION 'Cupo agotado al confirmar pago tardío de orden %.', p_order_id;
          END IF;
          UPDATE public.presale_batches
          SET stock_sold = stock_sold + v_item.quantity_purchased
          WHERE id = v_batch.id;
        END IF;
      END IF;
    END IF;
  END LOOP;

  UPDATE public.orders
  SET status = 'paid',
      mp_payment_id = p_mp_payment_id,
      mp_fee_cents = p_mp_fee_cents,
      mp_charges_cents = p_mp_charges_cents,
      platform_fee_cents = p_platform_fee_cents,
      net_venue_cents = p_net_venue_cents,
      mp_raw_financial_snapshot = p_mp_raw_snapshot,
      paid_at = COALESCE(paid_at, now())
  WHERE id = p_order_id;

  -- Insertar exactamente los QR individuales planificados
  FOR v_qr_row IN SELECT * FROM jsonb_array_elements(p_qr_rows)
  LOOP
    SELECT * INTO v_item
    FROM public.order_items
    WHERE id = (v_qr_row ->> 'order_item_id')::uuid
      AND order_id = p_order_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'order_item_id inválido para la orden %.', p_order_id;
    END IF;

    INSERT INTO public.qr_passes (
      id,
      venue_id,
      order_id,
      order_item_id,
      buyer_id,
      pass_type,
      unit_index,
      total_units_in_item,
      label_snapshot,
      event_date_snapshot,
      entry_window_snapshot,
      token_hash,
      status
    )
    VALUES (
      (v_qr_row ->> 'id')::uuid,
      v_order.venue_id,
      p_order_id,
      v_item.id,
      v_order.buyer_id,
      CASE WHEN v_item.item_type = 'ticket' THEN 'ticket'::public.qr_pass_type_enum ELSE 'consumption'::public.qr_pass_type_enum END,
      (v_qr_row ->> 'unit_index')::integer,
      v_item.quantity_purchased,
      v_item.snapshot_name || ' (' || (v_qr_row ->> 'unit_index') || ' de ' || v_item.quantity_purchased || ')',
      v_item.event_date_snapshot,
      v_item.entry_window_snapshot,
      v_qr_row ->> 'token_hash',
      'active'
    )
    ON CONFLICT (order_item_id, unit_index) DO NOTHING;
  END LOOP;

  -- Verificación estricta por ítem: cantidad emitida === quantity_purchased
  FOR v_item IN
    SELECT id, quantity_purchased
    FROM public.order_items
    WHERE order_id = p_order_id
  LOOP
    SELECT count(*) INTO v_item_qr_count
    FROM public.qr_passes
    WHERE order_item_id = v_item.id;

    IF v_item_qr_count <> v_item.quantity_purchased THEN
      RAISE EXCEPTION 'Inconsistencia en emisión QR para ítem %: esperados %, emitidos %.',
        v_item.id, v_item.quantity_purchased, v_item_qr_count;
    END IF;
    v_qr_count := v_qr_count + v_item_qr_count;
  END LOOP;

  v_settlement_status := CASE
    WHEN v_order.payment_mode_snapshot = 'split' THEN 'settled_via_split'::public.settlement_status_enum
    ELSE 'pending_transfer'::public.settlement_status_enum
  END;

  INSERT INTO public.venue_ledger_entries (
    venue_id,
    order_id,
    payment_mode,
    entry_type,
    gross_cents,
    mp_fee_cents,
    mp_charges_cents,
    platform_fee_cents,
    net_to_venue_cents,
    settlement_status
  )
  VALUES (
    v_order.venue_id,
    p_order_id,
    v_order.payment_mode_snapshot,
    'sale_credit',
    v_order.gross_amount_cents,
    COALESCE(p_mp_fee_cents, 0),
    COALESCE(p_mp_charges_cents, 0),
    COALESCE(p_platform_fee_cents, 0),
    COALESCE(p_net_venue_cents, v_order.gross_amount_cents),
    v_settlement_status
  );

  RETURN jsonb_build_object(
    'ok', true,
    'already_paid', false,
    'order_id', p_order_id,
    'qr_count', v_qr_count
  );
END;
$$;

-- 4. Validación atómica de QR individual (Puerta vs Barra, bloqueo FOR UPDATE, 1 único uso)
CREATE OR REPLACE FUNCTION public.validate_qr_pass_atomic(
  p_token_hash text,
  p_staff_membership_id uuid,
  p_staff_venue_id uuid,
  p_staff_role public.venue_role_enum,
  p_now timestamptz DEFAULT now()
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pass record;
  v_ticket_window record;
  v_used_at timestamptz;
BEGIN
  IF p_staff_role NOT IN ('door_staff', 'bar_staff') THEN
    RETURN jsonb_build_object(
      'approved', false,
      'result', 'rejected_wrong_role',
      'message', 'Rol no habilitado para validar códigos QR.'
    );
  END IF;

  SELECT * INTO v_pass
  FROM public.qr_passes
  WHERE token_hash = p_token_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'approved', false,
      'result', 'rejected_not_found',
      'message', 'Código QR inexistente o inválido.'
    );
  END IF;

  -- Aislamiento por boliche (no exponer detalles de otro establecimiento)
  IF v_pass.venue_id <> p_staff_venue_id THEN
    RETURN jsonb_build_object(
      'approved', false,
      'result', 'rejected_wrong_venue',
      'message', 'Este QR pertenece a otro establecimiento.'
    );
  END IF;

  -- Separación estricta Puerta (ticket) vs Barra (consumption)
  IF (p_staff_role = 'door_staff' AND v_pass.pass_type <> 'ticket')
     OR (p_staff_role = 'bar_staff' AND v_pass.pass_type <> 'consumption') THEN
    INSERT INTO public.qr_validations (
      venue_id, qr_pass_id, staff_membership_id, staff_role_snapshot, result, validated_at
    )
    VALUES (
      v_pass.venue_id, v_pass.id, p_staff_membership_id, p_staff_role, 'rejected_wrong_role', p_now
    );

    RETURN jsonb_build_object(
      'approved', false,
      'result', 'rejected_wrong_role',
      'message', CASE
        WHEN p_staff_role = 'door_staff' THEN 'Este QR es de consumición en barra, no es una entrada.'
        ELSE 'Este QR es de entrada en puerta, no es una consumición.'
      END
    );
  END IF;

  -- Bloqueo de doble uso
  IF v_pass.status = 'used' THEN
    INSERT INTO public.qr_validations (
      venue_id, qr_pass_id, staff_membership_id, staff_role_snapshot, result, validated_at
    )
    VALUES (
      v_pass.venue_id, v_pass.id, p_staff_membership_id, p_staff_role, 'rejected_already_used', p_now
    );

    RETURN jsonb_build_object(
      'approved', false,
      'result', 'rejected_already_used',
      'label', v_pass.label_snapshot,
      'used_at', v_pass.used_at,
      'message', 'Este QR ya fue utilizado.'
    );
  END IF;

  IF v_pass.status IN ('revoked', 'expired') THEN
    INSERT INTO public.qr_validations (
      venue_id, qr_pass_id, staff_membership_id, staff_role_snapshot, result, validated_at
    )
    VALUES (
      v_pass.venue_id, v_pass.id, p_staff_membership_id, p_staff_role, 'rejected_revoked', p_now
    );

    RETURN jsonb_build_object(
      'approved', false,
      'result', 'rejected_revoked',
      'label', v_pass.label_snapshot,
      'message', 'Este QR se encuentra revocado o vencido.'
    );
  END IF;

  -- Para entradas en puerta: verificar ventana horaria del tipo de entrada
  IF v_pass.pass_type = 'ticket' THEN
    SELECT tt.entry_valid_from, tt.entry_valid_until
    INTO v_ticket_window
    FROM public.order_items oi
    JOIN public.presale_batches pb ON pb.id = oi.item_ref_id
    JOIN public.ticket_types tt ON tt.id = pb.ticket_type_id
    WHERE oi.id = v_pass.order_item_id;

    IF FOUND AND (p_now < v_ticket_window.entry_valid_from OR p_now > v_ticket_window.entry_valid_until) THEN
      INSERT INTO public.qr_validations (
        venue_id, qr_pass_id, staff_membership_id, staff_role_snapshot, result, validated_at
      )
      VALUES (
        v_pass.venue_id, v_pass.id, p_staff_membership_id, p_staff_role, 'rejected_invalid_time', p_now
      );

      RETURN jsonb_build_object(
        'approved', false,
        'result', 'rejected_invalid_time',
        'label', v_pass.label_snapshot,
        'event_date', v_pass.event_date_snapshot,
        'entry_window', v_pass.entry_window_snapshot,
        'message', 'Entrada fuera de la fecha u horario de ingreso permitido.'
      );
    END IF;
  END IF;

  -- Consumo atómico único
  UPDATE public.qr_passes
  SET status = 'used',
      used_at = p_now,
      used_by_membership_id = p_staff_membership_id
  WHERE id = v_pass.id
  RETURNING used_at INTO v_used_at;

  INSERT INTO public.qr_validations (
    venue_id, qr_pass_id, staff_membership_id, staff_role_snapshot, result, validated_at
  )
  VALUES (
    v_pass.venue_id, v_pass.id, p_staff_membership_id, p_staff_role, 'approved', p_now
  );

  RETURN jsonb_build_object(
    'approved', true,
    'result', 'approved',
    'qr_pass_id', v_pass.id,
    'pass_type', v_pass.pass_type,
    'label', v_pass.label_snapshot,
    'event_date', v_pass.event_date_snapshot,
    'entry_window', v_pass.entry_window_snapshot,
    'validated_at', v_used_at,
    'message', CASE
      WHEN v_pass.pass_type = 'ticket' THEN 'ENTRADA VÁLIDA — INGRESO AUTORIZADO'
      ELSE 'CONSUMICIÓN VÁLIDA — ENTREGADA'
    END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_order_with_stock_reservation(uuid, uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.release_expired_order_reservations() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.confirm_order_payment_and_emit_qrs(uuid, text, integer, integer, integer, integer, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_qr_pass_atomic(text, uuid, uuid, public.venue_role_enum, timestamptz) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.create_order_with_stock_reservation(uuid, uuid, text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.release_expired_order_reservations() TO service_role;
GRANT EXECUTE ON FUNCTION public.confirm_order_payment_and_emit_qrs(uuid, text, integer, integer, integer, integer, jsonb, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.validate_qr_pass_atomic(text, uuid, uuid, public.venue_role_enum, timestamptz) TO service_role;
