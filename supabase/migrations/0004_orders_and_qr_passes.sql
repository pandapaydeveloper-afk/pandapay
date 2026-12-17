-- =============================================================================
-- PandaPay — Migración 0004: Órdenes, Ítems, Pases QR Individuales y Validaciones
-- =============================================================================

-- 1. Órdenes de compra (una orden puede incluir entradas, consumiciones o ambas)
CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL REFERENCES public.venues(id) ON DELETE RESTRICT,
  buyer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  payment_mode_snapshot public.payment_mode_enum NOT NULL,
  gross_amount_cents integer NOT NULL CHECK (gross_amount_cents >= 0),
  mp_fee_cents integer CHECK (mp_fee_cents IS NULL OR mp_fee_cents >= 0),
  mp_charges_cents integer CHECK (mp_charges_cents IS NULL OR mp_charges_cents >= 0),
  platform_fee_cents integer CHECK (platform_fee_cents IS NULL OR platform_fee_cents >= 0),
  net_venue_cents integer CHECK (net_venue_cents IS NULL OR net_venue_cents >= 0),
  mp_raw_financial_snapshot jsonb,
  status public.order_status_enum NOT NULL DEFAULT 'pending',
  mp_preference_id text,
  mp_payment_id text UNIQUE,
  idempotency_key text NOT NULL UNIQUE,
  paid_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_orders_id_venue UNIQUE (id, venue_id)
);

CREATE INDEX idx_orders_venue_status_created
  ON public.orders (venue_id, status, created_at DESC);

CREATE INDEX idx_orders_buyer_created
  ON public.orders (buyer_id, created_at DESC);

CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Líneas de orden (snapshot inmutable de nombre, precio, fecha y horario)
CREATE TABLE public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL,
  order_id uuid NOT NULL,
  item_type public.item_type_enum NOT NULL,
  item_ref_id uuid NOT NULL,
  event_date_snapshot date,
  entry_window_snapshot text,
  snapshot_name text NOT NULL CHECK (length(trim(snapshot_name)) >= 1),
  unit_price_cents integer NOT NULL CHECK (unit_price_cents >= 0),
  quantity_purchased integer NOT NULL CHECK (quantity_purchased > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_order_items_id_venue UNIQUE (id, venue_id),
  CONSTRAINT uq_order_items_consistency UNIQUE (id, venue_id, item_type, quantity_purchased),
  CONSTRAINT fk_order_items_order_same_venue
    FOREIGN KEY (order_id, venue_id)
    REFERENCES public.orders(id, venue_id)
    ON DELETE CASCADE,
  CONSTRAINT chk_order_items_ticket_requires_date CHECK (
    item_type <> 'ticket' OR event_date_snapshot IS NOT NULL
  )
);

CREATE INDEX idx_order_items_order
  ON public.order_items (order_id, item_type);

-- 3. Pases QR individuales: 1 fila = 1 unidad comprada = 1 único uso
CREATE TABLE public.qr_passes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL,
  order_id uuid NOT NULL,
  order_item_id uuid NOT NULL,
  buyer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  pass_type public.qr_pass_type_enum NOT NULL,
  unit_index integer NOT NULL,
  total_units_in_item integer NOT NULL,
  label_snapshot text NOT NULL,
  event_date_snapshot date,
  entry_window_snapshot text,
  token_hash text NOT NULL UNIQUE CHECK (length(token_hash) >= 32),
  status public.qr_pass_status_enum NOT NULL DEFAULT 'active',
  used_at timestamptz,
  used_by_membership_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_qr_passes_id_venue UNIQUE (id, venue_id),
  CONSTRAINT uq_qr_passes_item_unit UNIQUE (order_item_id, unit_index),
  CONSTRAINT chk_qr_passes_unit_range CHECK (unit_index >= 1 AND unit_index <= total_units_in_item),
  CONSTRAINT chk_qr_passes_used_audit CHECK (
    (status = 'used' AND used_at IS NOT NULL AND used_by_membership_id IS NOT NULL)
    OR (status <> 'used')
  ),
  CONSTRAINT fk_qr_passes_order_same_venue
    FOREIGN KEY (order_id, venue_id)
    REFERENCES public.orders(id, venue_id)
    ON DELETE CASCADE,
  CONSTRAINT fk_qr_passes_item_same_venue
    FOREIGN KEY (order_item_id, venue_id)
    REFERENCES public.order_items(id, venue_id)
    ON DELETE CASCADE,
  CONSTRAINT fk_qr_passes_staff_same_venue
    FOREIGN KEY (used_by_membership_id, venue_id)
    REFERENCES public.venue_memberships(id, venue_id)
    ON DELETE RESTRICT
);

CREATE INDEX idx_qr_passes_buyer_type_status
  ON public.qr_passes (buyer_id, pass_type, status);

CREATE INDEX idx_qr_passes_venue_status
  ON public.qr_passes (venue_id, pass_type, status);

CREATE TRIGGER trg_qr_passes_updated_at
  BEFORE UPDATE ON public.qr_passes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Garantiza que total_units_in_item === order_items.quantity_purchased y pass_type coincida con item_type
CREATE OR REPLACE FUNCTION public.enforce_qr_pass_item_integrity()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_item record;
BEGIN
  SELECT oi.quantity_purchased, oi.item_type, oi.order_id, o.buyer_id
  INTO v_item
  FROM public.order_items oi
  JOIN public.orders o ON o.id = oi.order_id
  WHERE oi.id = NEW.order_item_id
    AND oi.venue_id = NEW.venue_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El order_item (%) no pertenece al boliche (%)', NEW.order_item_id, NEW.venue_id;
  END IF;

  IF NEW.order_id <> v_item.order_id THEN
    RAISE EXCEPTION 'order_id no coincide con el order_item asociado';
  END IF;

  IF NEW.buyer_id <> v_item.buyer_id THEN
    RAISE EXCEPTION 'buyer_id del QR no coincide con el comprador de la orden';
  END IF;

  IF NEW.total_units_in_item <> v_item.quantity_purchased THEN
    RAISE EXCEPTION 'total_units_in_item (%) debe coincidir con quantity_purchased (%)',
      NEW.total_units_in_item, v_item.quantity_purchased;
  END IF;

  IF v_item.item_type = 'ticket' AND NEW.pass_type <> 'ticket' THEN
    RAISE EXCEPTION 'Un ítem tipo ticket debe emitir qr_pass con pass_type = ticket';
  END IF;

  IF v_item.item_type = 'product' AND NEW.pass_type <> 'consumption' THEN
    RAISE EXCEPTION 'Un ítem tipo product debe emitir qr_pass con pass_type = consumption';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_enforce_qr_pass_item_integrity
  BEFORE INSERT OR UPDATE OF order_item_id, order_id, venue_id, buyer_id, pass_type, total_units_in_item
  ON public.qr_passes
  FOR EACH ROW EXECUTE FUNCTION public.enforce_qr_pass_item_integrity();

-- 4. Bitácora inmutable de validaciones QR (Puerta vs Barra)
CREATE TABLE public.qr_validations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL REFERENCES public.venues(id) ON DELETE RESTRICT,
  qr_pass_id uuid NOT NULL,
  staff_membership_id uuid NOT NULL,
  staff_role_snapshot public.venue_role_enum NOT NULL CHECK (staff_role_snapshot IN ('door_staff', 'bar_staff')),
  result public.qr_validation_result_enum NOT NULL,
  validated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_qr_validations_pass_same_venue
    FOREIGN KEY (qr_pass_id, venue_id)
    REFERENCES public.qr_passes(id, venue_id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_qr_validations_staff_same_venue
    FOREIGN KEY (staff_membership_id, venue_id)
    REFERENCES public.venue_memberships(id, venue_id)
    ON DELETE RESTRICT
);

CREATE INDEX idx_qr_validations_venue_time
  ON public.qr_validations (venue_id, validated_at DESC);

CREATE INDEX idx_qr_validations_pass
  ON public.qr_validations (qr_pass_id, validated_at DESC);
