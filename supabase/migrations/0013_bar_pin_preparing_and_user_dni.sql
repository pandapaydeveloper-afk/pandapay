-- =============================================================================
-- PandaPay — Migración 0013: Registro (Nombre, Edad, DNI), PIN de 3 dígitos y Liberación Doble en Barra
-- =============================================================================

-- 1. Campos obligatorios de identidad para clientes (primer acceso)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS age integer CHECK (age IS NULL OR (age BETWEEN 18 AND 110)),
  ADD COLUMN IF NOT EXISTS dni text CHECK (dni IS NULL OR dni ~ '^[0-9]{7,9}$');

-- Preserva full_name, age y dni cuando se envían en raw_user_meta_data durante signUp
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_raw_age text := NULLIF(trim(COALESCE(NEW.raw_user_meta_data ->> 'age', '')), '');
  v_raw_dni text := NULLIF(regexp_replace(COALESCE(NEW.raw_user_meta_data ->> 'dni', ''), '\D', '', 'g'), '');
  v_age integer := NULL;
  v_dni text := NULL;
BEGIN
  IF v_raw_age ~ '^[0-9]{1,3}$' THEN
    IF v_raw_age::integer BETWEEN 18 AND 110 THEN
      v_age := v_raw_age::integer;
    END IF;
  END IF;

  IF v_raw_dni ~ '^[0-9]{7,9}$' THEN
    v_dni := v_raw_dni;
  END IF;

  INSERT INTO public.profiles (id, full_name, email, phone, age, dni, global_role, is_internal_staff)
  VALUES (
    NEW.id,
    NULLIF(trim(COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name', '')), ''),
    NEW.email,
    NEW.phone,
    v_age,
    v_dni,
    'user',
    COALESCE((NEW.raw_user_meta_data ->> 'is_internal_staff')::boolean, false)
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

-- 2. Estado 'preparing' y auditoría 'preparing_started' para flujo exprés de barra
ALTER TYPE public.qr_pass_status_enum ADD VALUE IF NOT EXISTS 'preparing';
ALTER TYPE public.qr_validation_result_enum ADD VALUE IF NOT EXISTS 'preparing_started';

-- 3. Columnas de PIN de 3 dígitos y preparación en qr_passes
ALTER TABLE public.qr_passes
  ADD COLUMN IF NOT EXISTS pickup_pin char(3) CHECK (pickup_pin IS NULL OR pickup_pin ~ '^[0-9]{3}$'),
  ADD COLUMN IF NOT EXISTS preparing_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS preparing_by_membership_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'fk_qr_passes_preparing_staff_same_venue'
  ) THEN
    ALTER TABLE public.qr_passes
      ADD CONSTRAINT fk_qr_passes_preparing_staff_same_venue
      FOREIGN KEY (preparing_by_membership_id, venue_id)
      REFERENCES public.venue_memberships(id, venue_id)
      ON DELETE RESTRICT;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_qr_passes_venue_pin_lookup
  ON public.qr_passes (venue_id, pickup_pin, status)
  WHERE pickup_pin IS NOT NULL;

-- 4. Generador de PIN de 3 dígitos único entre consumiciones activas/en preparación del boliche
CREATE OR REPLACE FUNCTION public.generate_unique_bar_pin(p_venue_id uuid)
RETURNS char(3)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pin char(3);
  v_exists boolean;
  v_attempt integer := 0;
BEGIN
  LOOP
    v_attempt := v_attempt + 1;
    v_pin := lpad((floor(random() * 1000))::integer::text, 3, '0')::char(3);

    SELECT EXISTS (
      SELECT 1
      FROM public.qr_passes qp
      WHERE qp.venue_id = p_venue_id
        AND qp.pass_type = 'consumption'
        AND qp.status::text IN ('active', 'preparing')
        AND qp.pickup_pin = v_pin
    ) INTO v_exists;

    IF NOT v_exists OR v_attempt >= 45 THEN
      RETURN v_pin;
    END IF;
  END LOOP;
END;
$$;

-- 5. Actualiza confirm_order_payment_and_emit_qrs para asignar PIN único de 3 cifras a cada consumición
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
  v_pass_type public.qr_pass_type_enum;
  v_pin char(3);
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

  FOR v_qr_row IN SELECT * FROM jsonb_array_elements(p_qr_rows)
  LOOP
    SELECT * INTO v_item
    FROM public.order_items
    WHERE id = (v_qr_row ->> 'order_item_id')::uuid
      AND order_id = p_order_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'order_item_id inválido para la orden %.', p_order_id;
    END IF;

    v_pass_type := CASE
      WHEN v_item.item_type = 'ticket' THEN 'ticket'::public.qr_pass_type_enum
      ELSE 'consumption'::public.qr_pass_type_enum
    END;

    v_pin := CASE
      WHEN v_pass_type = 'consumption' THEN public.generate_unique_bar_pin(v_order.venue_id)
      ELSE NULL
    END;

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
      pickup_pin,
      status
    )
    VALUES (
      (v_qr_row ->> 'id')::uuid,
      v_order.venue_id,
      p_order_id,
      v_item.id,
      v_order.buyer_id,
      v_pass_type,
      (v_qr_row ->> 'unit_index')::integer,
      v_item.quantity_purchased,
      v_item.snapshot_name || ' (' || (v_qr_row ->> 'unit_index') || ' de ' || v_item.quantity_purchased || ')',
      v_item.event_date_snapshot,
      v_item.entry_window_snapshot,
      v_qr_row ->> 'token_hash',
      v_pin,
      'active'
    )
    ON CONFLICT (order_item_id, unit_index) DO NOTHING;
  END LOOP;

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

-- 6. Validación QR: Puerta libera ingreso directo; Barra inicia 'preparing' (liberación doble)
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
  v_buyer record;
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

  IF v_pass.venue_id <> p_staff_venue_id THEN
    RETURN jsonb_build_object(
      'approved', false,
      'result', 'rejected_wrong_venue',
      'message', 'Este QR pertenece a otro establecimiento.'
    );
  END IF;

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

  SELECT full_name, dni INTO v_buyer
  FROM public.profiles
  WHERE id = v_pass.buyer_id;

  IF v_pass.status::text = 'used' THEN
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
      'customer_name', COALESCE(v_buyer.full_name, 'Cliente PandaPay'),
      'pickup_pin', v_pass.pickup_pin,
      'used_at', v_pass.used_at,
      'message', 'Este QR ya fue utilizado.'
    );
  END IF;

  IF v_pass.status::text IN ('revoked', 'expired') THEN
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

  -- Flujo Barra (liberación doble): escanear muestra datos y pasa a 'preparing'
  IF p_staff_role = 'bar_staff' THEN
    IF v_pass.status::text = 'preparing' THEN
      RETURN jsonb_build_object(
        'approved', true,
        'result', 'already_preparing',
        'stage', 'preparing',
        'qr_pass_id', v_pass.id,
        'pass_type', v_pass.pass_type,
        'label', v_pass.label_snapshot,
        'pickup_pin', v_pass.pickup_pin,
        'customer_name', COALESCE(v_buyer.full_name, 'Cliente PandaPay'),
        'customer_dni', v_buyer.dni,
        'preparing_started_at', v_pass.preparing_started_at,
        'message', 'TRAGO EN PREPARACIÓN — CONFIRMÁ LA ENTREGA AL TERMINAR'
      );
    END IF;

    UPDATE public.qr_passes
    SET status = 'preparing'::public.qr_pass_status_enum,
        preparing_started_at = p_now,
        preparing_by_membership_id = p_staff_membership_id
    WHERE id = v_pass.id;

    INSERT INTO public.qr_validations (
      venue_id, qr_pass_id, staff_membership_id, staff_role_snapshot, result, validated_at
    )
    VALUES (
      v_pass.venue_id, v_pass.id, p_staff_membership_id, p_staff_role, 'preparing_started'::public.qr_validation_result_enum, p_now
    );

    RETURN jsonb_build_object(
      'approved', true,
      'result', 'preparing_started',
      'stage', 'preparing',
      'qr_pass_id', v_pass.id,
      'pass_type', v_pass.pass_type,
      'label', v_pass.label_snapshot,
      'pickup_pin', v_pass.pickup_pin,
      'customer_name', COALESCE(v_buyer.full_name, 'Cliente PandaPay'),
      'customer_dni', v_buyer.dni,
      'preparing_started_at', p_now,
      'message', 'PREPARANDO TRAGO — CONFIRMÁ LA ENTREGA PARA LIBERAR EL QR'
    );
  END IF;

  -- Flujo Puerta: verificación horaria y consumo único directo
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
      'customer_name', COALESCE(v_buyer.full_name, 'Cliente PandaPay'),
      'event_date', v_pass.event_date_snapshot,
      'entry_window', v_pass.entry_window_snapshot,
      'message', 'Entrada fuera de la fecha u horario de ingreso permitido.'
    );
  END IF;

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
    'stage', 'used',
    'qr_pass_id', v_pass.id,
    'pass_type', v_pass.pass_type,
    'label', v_pass.label_snapshot,
    'customer_name', COALESCE(v_buyer.full_name, 'Cliente PandaPay'),
    'event_date', v_pass.event_date_snapshot,
    'entry_window', v_pass.entry_window_snapshot,
    'validated_at', v_used_at,
    'message', 'ENTRADA VÁLIDA — INGRESO AUTORIZADO'
  );
END;
$$;

-- 7. Segundo paso de liberación doble en Barra: confirma entrega y consume el QR definitivamente
CREATE OR REPLACE FUNCTION public.confirm_bar_qr_delivery_atomic(
  p_qr_pass_id uuid,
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
  v_buyer record;
  v_used_at timestamptz;
BEGIN
  IF p_staff_role <> 'bar_staff' THEN
    RETURN jsonb_build_object(
      'approved', false,
      'result', 'rejected_wrong_role',
      'message', 'Solo el personal de barra puede confirmar entregas de consumiciones.'
    );
  END IF;

  SELECT * INTO v_pass
  FROM public.qr_passes
  WHERE id = p_qr_pass_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'approved', false,
      'result', 'rejected_not_found',
      'message', 'Consumición no encontrada.'
    );
  END IF;

  IF v_pass.venue_id <> p_staff_venue_id THEN
    RETURN jsonb_build_object(
      'approved', false,
      'result', 'rejected_wrong_venue',
      'message', 'Esta consumición pertenece a otro boliche.'
    );
  END IF;

  IF v_pass.pass_type <> 'consumption' THEN
    RETURN jsonb_build_object(
      'approved', false,
      'result', 'rejected_wrong_role',
      'message', 'Este QR no corresponde a una consumición de barra.'
    );
  END IF;

  SELECT full_name, dni INTO v_buyer
  FROM public.profiles
  WHERE id = v_pass.buyer_id;

  IF v_pass.status::text = 'used' THEN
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
      'customer_name', COALESCE(v_buyer.full_name, 'Cliente PandaPay'),
      'pickup_pin', v_pass.pickup_pin,
      'used_at', v_pass.used_at,
      'message', 'Este QR ya fue entregado y consumido.'
    );
  END IF;

  IF v_pass.status::text NOT IN ('preparing', 'active') THEN
    RETURN jsonb_build_object(
      'approved', false,
      'result', 'rejected_revoked',
      'label', v_pass.label_snapshot,
      'message', 'Esta consumición se encuentra revocada o vencida.'
    );
  END IF;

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
    'stage', 'used',
    'qr_pass_id', v_pass.id,
    'pass_type', v_pass.pass_type,
    'label', v_pass.label_snapshot,
    'pickup_pin', v_pass.pickup_pin,
    'customer_name', COALESCE(v_buyer.full_name, 'Cliente PandaPay'),
    'validated_at', v_used_at,
    'message', 'ENTREGA CONFIRMADA — QR CONSUMIDO'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.generate_unique_bar_pin(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.confirm_bar_qr_delivery_atomic(uuid, uuid, uuid, public.venue_role_enum, timestamptz) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.generate_unique_bar_pin(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.confirm_bar_qr_delivery_atomic(uuid, uuid, uuid, public.venue_role_enum, timestamptz) TO service_role;
