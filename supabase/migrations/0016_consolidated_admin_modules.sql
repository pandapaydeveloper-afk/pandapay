-- =============================================================================
-- PandaPay — Migración 0016: Carrusel Dinámico, Preventas de Consumiciones,
-- Horarios Fijos de Apertura/Cierre y Entradas General/VIP con Cupo + Desbloqueo QR 30m
-- =============================================================================

-- 1. Configuración de carrusel dinámico y sincronización horaria operativa en venues
ALTER TABLE public.venues
  ADD COLUMN IF NOT EXISTS carousel_autoplay boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS carousel_interval_seconds integer NOT NULL DEFAULT 4,
  ADD COLUMN IF NOT EXISTS sync_sales_with_schedule boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sync_staff_with_schedule boolean NOT NULL DEFAULT false;

ALTER TABLE public.venues
  DROP CONSTRAINT IF EXISTS venues_carousel_interval_chk,
  ADD CONSTRAINT venues_carousel_interval_chk
    CHECK (carousel_interval_seconds BETWEEN 1 AND 30);

-- 2. Venta anticipada de consumiciones (ítems/combos con % OFF, ventana y límite opcional)
CREATE TABLE IF NOT EXISTS public.product_presales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
  product_id uuid NOT NULL,
  title text,
  discount_percent integer NOT NULL CHECK (discount_percent BETWEEN 1 AND 95),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  max_units integer CHECK (max_units IS NULL OR max_units > 0),
  units_reserved integer NOT NULL DEFAULT 0 CHECK (units_reserved >= 0),
  units_sold integer NOT NULL DEFAULT 0 CHECK (units_sold >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_product_presales_window CHECK (ends_at > starts_at),
  CONSTRAINT chk_product_presales_units CHECK (max_units IS NULL OR (units_reserved + units_sold) <= max_units),
  CONSTRAINT fk_product_presales_product_same_venue
    FOREIGN KEY (product_id, venue_id)
    REFERENCES public.products(id, venue_id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_product_presales_venue_active_window
  ON public.product_presales (venue_id, product_id, is_active, starts_at, ends_at);

DROP TRIGGER IF EXISTS trg_product_presales_updated_at ON public.product_presales;
CREATE TRIGGER trg_product_presales_updated_at
  BEFORE UPDATE ON public.product_presales
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS product_presale_id uuid REFERENCES public.product_presales(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS regular_unit_price_cents integer,
  ADD COLUMN IF NOT EXISTS discount_percent integer NOT NULL DEFAULT 0 CHECK (discount_percent BETWEEN 0 AND 95);

-- 3. Horarios fijos recurrentes por día y franja horaria
CREATE TABLE IF NOT EXISTS public.venue_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
  day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  open_time time NOT NULL,
  close_time time NOT NULL,
  closes_next_day boolean NOT NULL DEFAULT false,
  label text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_venue_schedules_venue_day
  ON public.venue_schedules (venue_id, day_of_week, is_active);

DROP TRIGGER IF EXISTS trg_venue_schedules_updated_at ON public.venue_schedules;
CREATE TRIGGER trg_venue_schedules_updated_at
  BEFORE UPDATE ON public.venue_schedules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Categoría de entradas General vs. VIP en ticket_types
ALTER TABLE public.ticket_types
  ADD COLUMN IF NOT EXISTS tier_category text NOT NULL DEFAULT 'general';

ALTER TABLE public.ticket_types
  DROP CONSTRAINT IF EXISTS ticket_types_tier_category_chk,
  ADD CONSTRAINT ticket_types_tier_category_chk
    CHECK (tier_category IN ('general', 'vip'));

-- 5. RLS y permisos de las nuevas tablas
ALTER TABLE public.product_presales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venue_schedules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS product_presales_read_public ON public.product_presales;
CREATE POLICY product_presales_read_public
  ON public.product_presales FOR SELECT
  USING (
    (
      is_active = true
      AND EXISTS (
        SELECT 1 FROM public.venues v
        WHERE v.id = venue_id AND v.status = 'active'
      )
    )
    OR public.is_superadmin()
    OR public.is_venue_member(venue_id)
  );

DROP POLICY IF EXISTS product_presales_admin_write ON public.product_presales;
CREATE POLICY product_presales_admin_write
  ON public.product_presales FOR ALL
  USING (
    public.is_superadmin()
    OR public.has_venue_permission(venue_id, 'presales.manage')
    OR public.has_venue_permission(venue_id, 'products.manage')
    OR public.has_venue_permission(venue_id, 'prices.edit')
  )
  WITH CHECK (
    public.is_superadmin()
    OR public.has_venue_permission(venue_id, 'presales.manage')
    OR public.has_venue_permission(venue_id, 'products.manage')
    OR public.has_venue_permission(venue_id, 'prices.edit')
  );

DROP POLICY IF EXISTS venue_schedules_read_public ON public.venue_schedules;
CREATE POLICY venue_schedules_read_public
  ON public.venue_schedules FOR SELECT
  USING (
    (
      is_active = true
      AND EXISTS (
        SELECT 1 FROM public.venues v
        WHERE v.id = venue_id AND v.status = 'active'
      )
    )
    OR public.is_superadmin()
    OR public.is_venue_member(venue_id)
  );

DROP POLICY IF EXISTS venue_schedules_admin_write ON public.venue_schedules;
CREATE POLICY venue_schedules_admin_write
  ON public.venue_schedules FOR ALL
  USING (
    public.is_superadmin()
    OR public.is_venue_owner(venue_id)
    OR public.has_venue_permission(venue_id, 'tickets.manage')
  )
  WITH CHECK (
    public.is_superadmin()
    OR public.is_venue_owner(venue_id)
    OR public.has_venue_permission(venue_id, 'tickets.manage')
  );

GRANT SELECT ON public.product_presales TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.product_presales TO authenticated;
GRANT SELECT ON public.venue_schedules TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.venue_schedules TO authenticated;

-- 6. Helper horario operativo del boliche (zona horaria America/Argentina/Buenos_Aires)
CREATE OR REPLACE FUNCTION public.is_venue_within_schedule(
  p_venue_id uuid,
  p_at timestamptz DEFAULT now()
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_local_ts timestamp;
  v_dow integer;
  v_prev_dow integer;
  v_local_time time;
  v_has_schedules boolean;
  v_open boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.venue_schedules
    WHERE venue_id = p_venue_id AND is_active = true
  ) INTO v_has_schedules;

  IF NOT v_has_schedules THEN
    RETURN true;
  END IF;

  v_local_ts := p_at AT TIME ZONE 'America/Argentina/Buenos_Aires';
  v_dow := EXTRACT(DOW FROM v_local_ts)::integer;
  v_prev_dow := (v_dow + 6) % 7;
  v_local_time := v_local_ts::time;

  SELECT EXISTS (
    SELECT 1
    FROM public.venue_schedules vs
    WHERE vs.venue_id = p_venue_id
      AND vs.is_active = true
      AND (
        (
          vs.day_of_week = v_dow
          AND (
            (NOT vs.closes_next_day AND v_local_time >= vs.open_time AND v_local_time <= vs.close_time)
            OR (vs.closes_next_day AND v_local_time >= vs.open_time)
          )
        )
        OR (
          vs.day_of_week = v_prev_dow
          AND vs.closes_next_day = true
          AND v_local_time <= vs.close_time
        )
      )
  ) INTO v_open;

  RETURN COALESCE(v_open, false);
END;
$$;

-- 7. Orden atómica con descuentos de venta anticipada de barra, cupo por categoría y horario operativo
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
  v_venue record;
  v_pay_settings record;
  v_order_id uuid;
  v_gross_cents integer := 0;
  v_item jsonb;
  v_item_type public.item_type_enum;
  v_item_ref_id uuid;
  v_qty integer;
  v_product record;
  v_presale record;
  v_effective_price integer;
  v_discount_pct integer;
  v_presale_id uuid;
  v_snapshot_label text;
  v_batch record;
  v_tier_used integer;
  v_window_label text;
  v_is_within_schedule boolean;
BEGIN
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'El carrito está vacío.';
  END IF;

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

  SELECT status, sync_sales_with_schedule
  INTO v_venue
  FROM public.venues
  WHERE id = p_venue_id
  FOR SHARE;

  IF NOT FOUND OR v_venue.status <> 'active' THEN
    RAISE EXCEPTION 'El boliche no está disponible en este momento.';
  END IF;

  v_is_within_schedule := public.is_venue_within_schedule(p_venue_id, now());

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

      -- Buscar preventa anticipada activa para esta consumición
      SELECT pp.*
      INTO v_presale
      FROM public.product_presales pp
      WHERE pp.venue_id = p_venue_id
        AND pp.product_id = v_product.id
        AND pp.is_active = true
        AND pp.starts_at <= now()
        AND pp.ends_at >= now()
        AND (pp.max_units IS NULL OR (pp.units_reserved + pp.units_sold + v_qty) <= pp.max_units)
      ORDER BY pp.discount_percent DESC, pp.created_at DESC
      LIMIT 1
      FOR UPDATE;

      IF FOUND THEN
        UPDATE public.product_presales
        SET units_reserved = units_reserved + v_qty
        WHERE id = v_presale.id;

        v_presale_id := v_presale.id;
        v_discount_pct := v_presale.discount_percent;
        v_effective_price := GREATEST(0, round(v_product.price_cents * (100 - v_discount_pct) / 100.0)::integer);
        v_snapshot_label := v_product.name || ' (Preventa ' || v_discount_pct || '% OFF)';
      ELSE
        -- Si no aplica preventa activa y el boliche sincroniza ventas con horario fijo, validar apertura
        IF v_venue.sync_sales_with_schedule AND NOT v_is_within_schedule THEN
          RAISE EXCEPTION 'El boliche está fuera de su horario operativo programado para ventas regulares en barra.';
        END IF;

        v_presale_id := NULL;
        v_discount_pct := 0;
        v_effective_price := v_product.price_cents;
        v_snapshot_label := v_product.name;
      END IF;

      INSERT INTO public.order_items (
        venue_id,
        order_id,
        item_type,
        item_ref_id,
        product_presale_id,
        regular_unit_price_cents,
        discount_percent,
        snapshot_name,
        unit_price_cents,
        quantity_purchased
      )
      VALUES (
        p_venue_id,
        v_order_id,
        'product',
        v_product.id,
        v_presale_id,
        v_product.price_cents,
        v_discount_pct,
        v_snapshot_label,
        v_effective_price,
        v_qty
      );

      v_gross_cents := v_gross_cents + (v_effective_price * v_qty);

    ELSIF v_item_type = 'ticket' THEN
      SELECT
        pb.id,
        pb.ticket_type_id,
        pb.name AS batch_name,
        pb.price_cents,
        pb.stock_total,
        pb.stock_reserved,
        pb.stock_sold,
        pb.starts_at,
        pb.ends_at,
        pb.is_active AS batch_active,
        tt.name AS ticket_name,
        tt.tier_category,
        tt.total_capacity,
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
      FOR UPDATE OF pb, tt;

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

      SELECT COALESCE(SUM(stock_reserved + stock_sold), 0)
      INTO v_tier_used
      FROM public.presale_batches
      WHERE ticket_type_id = v_batch.ticket_type_id;

      IF (v_tier_used + v_qty) > v_batch.total_capacity THEN
        RAISE EXCEPTION 'Cupo máximo agotado para "%". Disponible: %.',
          v_batch.ticket_name,
          GREATEST(0, v_batch.total_capacity - v_tier_used);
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
        v_batch.ticket_name || ' (' || upper(v_batch.tier_category) || ') • ' || v_batch.batch_name,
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

-- 8. Liberar reservas expiradas (entradas + preventas promocionales de consumiciones)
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
      SELECT item_type, item_ref_id, product_presale_id, quantity_purchased
      FROM public.order_items
      WHERE order_id = v_order.id
    LOOP
      IF v_item.item_type = 'ticket' THEN
        UPDATE public.presale_batches
        SET stock_reserved = GREATEST(0, stock_reserved - v_item.quantity_purchased)
        WHERE id = v_item.item_ref_id;
      ELSIF v_item.item_type = 'product' AND v_item.product_presale_id IS NOT NULL THEN
        UPDATE public.product_presales
        SET units_reserved = GREATEST(0, units_reserved - v_item.quantity_purchased)
        WHERE id = v_item.product_presale_id;
      END IF;
    END LOOP;

    UPDATE public.orders
    SET status = 'expired'
    WHERE id = v_order.id;

    v_released := v_released + 1;
  END LOOP;

  RETURN v_released;
END;
$$;

-- 9. Confirmación de pago consolidando stock de entradas y preventas de consumiciones + PIN de barra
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
  v_presale record;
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
    ELSIF v_item.item_type = 'product' AND v_item.product_presale_id IS NOT NULL THEN
      SELECT * INTO v_presale
      FROM public.product_presales
      WHERE id = v_item.product_presale_id
      FOR UPDATE;

      IF FOUND THEN
        IF v_order.status = 'pending' THEN
          UPDATE public.product_presales
          SET units_reserved = GREATEST(0, units_reserved - v_item.quantity_purchased),
              units_sold = units_sold + v_item.quantity_purchased
          WHERE id = v_presale.id;
        ELSE
          IF v_presale.max_units IS NOT NULL
             AND (v_presale.units_reserved + v_presale.units_sold + v_item.quantity_purchased) > v_presale.max_units THEN
            RAISE EXCEPTION 'Cupo promocional agotado para pago tardío de orden %.', p_order_id;
          END IF;
          UPDATE public.product_presales
          SET units_sold = units_sold + v_item.quantity_purchased
          WHERE id = v_presale.id;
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

-- 10. Validación atómica en puerta/barra con horario operativo y desbloqueo de entradas 30 min antes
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
  v_venue record;
  v_ticket_window record;
  v_used_at timestamptz;
  v_unlock_at timestamptz;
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

  SELECT sync_staff_with_schedule INTO v_venue
  FROM public.venues
  WHERE id = p_staff_venue_id;

  IF FOUND AND v_venue.sync_staff_with_schedule AND NOT public.is_venue_within_schedule(p_staff_venue_id, p_now) THEN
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
      'message', 'Validación bloqueada: el boliche está fuera de su horario operativo programado.'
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

  -- Flujo Barra (liberación doble)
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

  -- Flujo Puerta: desbloqueo 30 min antes del evento y verificación de franja de ingreso
  SELECT tt.entry_valid_from, tt.entry_valid_until, e.doors_open_at
  INTO v_ticket_window
  FROM public.order_items oi
  JOIN public.presale_batches pb ON pb.id = oi.item_ref_id
  JOIN public.ticket_types tt ON tt.id = pb.ticket_type_id
  JOIN public.events e ON e.id = tt.event_id
  WHERE oi.id = v_pass.order_item_id;

  IF FOUND THEN
    v_unlock_at := v_ticket_window.doors_open_at - interval '30 minutes';

    IF p_now < v_unlock_at THEN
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
        'message', 'Este QR aún está bloqueado. Se habilita 30 minutos antes del inicio del evento.'
      );
    END IF;

    IF p_now < LEAST(v_ticket_window.entry_valid_from, v_unlock_at) OR p_now > v_ticket_window.entry_valid_until THEN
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

REVOKE ALL ON FUNCTION public.is_venue_within_schedule(uuid, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_venue_within_schedule(uuid, timestamptz) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.create_order_with_stock_reservation(uuid, uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.release_expired_order_reservations() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.confirm_order_payment_and_emit_qrs(uuid, text, integer, integer, integer, integer, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_qr_pass_atomic(text, uuid, uuid, public.venue_role_enum, timestamptz) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.create_order_with_stock_reservation(uuid, uuid, text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.release_expired_order_reservations() TO service_role;
GRANT EXECUTE ON FUNCTION public.confirm_order_payment_and_emit_qrs(uuid, text, integer, integer, integer, integer, jsonb, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.validate_qr_pass_atomic(text, uuid, uuid, public.venue_role_enum, timestamptz) TO service_role;
