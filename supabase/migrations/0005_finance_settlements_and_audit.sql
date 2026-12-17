-- =============================================================================
-- PandaPay — Migración 0005: Finanzas Duales, Solicitudes de Modalidad, Liquidaciones y Auditoría
-- =============================================================================

-- 1. Configuración financiera por boliche (habilitaciones y comisión exclusivas de Superadmin)
CREATE TABLE public.venue_payment_settings (
  venue_id uuid PRIMARY KEY REFERENCES public.venues(id) ON DELETE CASCADE,
  split_enabled boolean NOT NULL DEFAULT false,
  centralized_enabled boolean NOT NULL DEFAULT true,
  active_mode public.payment_mode_enum NOT NULL DEFAULT 'centralized',
  split_commission_bps integer NOT NULL DEFAULT 0 CHECK (split_commission_bps BETWEEN 0 AND 5000),
  mp_collector_id text,
  mp_split_consent_status public.mp_consent_status_enum NOT NULL DEFAULT 'not_linked',
  mp_oauth_data_encrypted text,
  updated_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_venue_payment_active_mode_enabled CHECK (
    (active_mode = 'split' AND split_enabled = true)
    OR (active_mode = 'centralized' AND centralized_enabled = true)
    OR (split_enabled = false AND centralized_enabled = false)
  )
);

CREATE TRIGGER trg_venue_payment_settings_updated_at
  BEFORE UPDATE ON public.venue_payment_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Crea automáticamente configuración financiera inicial al dar de alta un boliche
CREATE OR REPLACE FUNCTION public.create_default_venue_payment_settings()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.venue_payment_settings (venue_id, split_enabled, centralized_enabled, active_mode, split_commission_bps)
  VALUES (NEW.id, false, true, 'centralized', 0)
  ON CONFLICT (venue_id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_venue_created_payment_settings
  AFTER INSERT ON public.venues
  FOR EACH ROW EXECUTE FUNCTION public.create_default_venue_payment_settings();

-- 2. Solicitudes de cambio de modalidad de cobro (Dueño solicita -> Superadmin aprueba/rechaza)
CREATE TABLE public.venue_payment_mode_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
  previous_mode public.payment_mode_enum NOT NULL,
  requested_mode public.payment_mode_enum NOT NULL,
  requested_by uuid NOT NULL REFERENCES public.profiles(id),
  reason text,
  status public.payment_mode_request_status_enum NOT NULL DEFAULT 'pending',
  reviewed_by uuid REFERENCES public.profiles(id),
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_mode_request_differs CHECK (previous_mode <> requested_mode),
  CONSTRAINT chk_mode_request_review_fields CHECK (
    (status IN ('approved', 'rejected') AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)
    OR (status IN ('pending', 'cancelled'))
  )
);

CREATE UNIQUE INDEX idx_one_pending_mode_request_per_venue
  ON public.venue_payment_mode_requests (venue_id)
  WHERE status = 'pending';

CREATE INDEX idx_mode_requests_venue_created
  ON public.venue_payment_mode_requests (venue_id, created_at DESC);

CREATE TRIGGER trg_venue_payment_mode_requests_updated_at
  BEFORE UPDATE ON public.venue_payment_mode_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Transferencias manuales registradas por Superadmin (< 24 h en Cobro Centralizado)
CREATE TABLE public.venue_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL REFERENCES public.venues(id) ON DELETE RESTRICT,
  total_transferred_cents integer NOT NULL CHECK (total_transferred_cents > 0),
  covered_from timestamptz NOT NULL,
  covered_to timestamptz NOT NULL,
  transfer_reference text NOT NULL CHECK (length(trim(transfer_reference)) >= 3),
  receipt_url text,
  status public.payout_status_enum NOT NULL DEFAULT 'completed',
  executed_by_superadmin_id uuid NOT NULL REFERENCES public.profiles(id),
  transferred_at timestamptz NOT NULL DEFAULT now(),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_venue_payouts_id_venue UNIQUE (id, venue_id),
  CONSTRAINT chk_venue_payouts_period CHECK (covered_to >= covered_from)
);

CREATE INDEX idx_venue_payouts_venue_transferred
  ON public.venue_payouts (venue_id, transferred_at DESC);

CREATE TRIGGER trg_venue_payouts_updated_at
  BEFORE UPDATE ON public.venue_payouts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Libro contable financiero separado por modalidad
CREATE TABLE public.venue_ledger_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL REFERENCES public.venues(id) ON DELETE RESTRICT,
  order_id uuid,
  payout_id uuid,
  payment_mode public.payment_mode_enum NOT NULL,
  entry_type public.ledger_entry_type_enum NOT NULL,
  gross_cents integer NOT NULL,
  mp_fee_cents integer NOT NULL DEFAULT 0,
  mp_charges_cents integer NOT NULL DEFAULT 0,
  platform_fee_cents integer NOT NULL DEFAULT 0,
  net_to_venue_cents integer NOT NULL,
  settlement_status public.settlement_status_enum NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_ledger_order_same_venue
    FOREIGN KEY (order_id, venue_id)
    REFERENCES public.orders(id, venue_id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_ledger_payout_same_venue
    FOREIGN KEY (payout_id, venue_id)
    REFERENCES public.venue_payouts(id, venue_id)
    ON DELETE RESTRICT
);

CREATE INDEX idx_venue_ledger_venue_status
  ON public.venue_ledger_entries (venue_id, payment_mode, settlement_status, created_at DESC);

-- 5. Bitácora de auditoría inmutable (solo inserción)
CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid REFERENCES public.venues(id) ON DELETE SET NULL,
  actor_profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_role text NOT NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  before_data jsonb,
  after_data jsonb,
  ip_address text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_venue_created
  ON public.audit_logs (venue_id, created_at DESC);

CREATE INDEX idx_audit_logs_action_created
  ON public.audit_logs (action, created_at DESC);

CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs es inmutable: no se permiten UPDATE ni DELETE';
END;
$$;

CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- Auditoría automática de solicitudes, aprobaciones y rechazos de cambio de modalidad
CREATE OR REPLACE FUNCTION public.audit_payment_mode_request_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_action text;
  v_actor uuid;
  v_role text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_action := 'payment_mode_change_requested';
    v_actor := NEW.requested_by;
    v_role := 'owner';
    INSERT INTO public.audit_logs (venue_id, actor_profile_id, actor_role, action, entity_type, entity_id, before_data, after_data)
    VALUES (
      NEW.venue_id,
      v_actor,
      v_role,
      v_action,
      'venue_payment_mode_requests',
      NEW.id::text,
      jsonb_build_object('active_mode', NEW.previous_mode),
      jsonb_build_object('requested_mode', NEW.requested_mode, 'status', NEW.status, 'reason', NEW.reason)
    );
  ELSIF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
    v_action := 'payment_mode_change_' || NEW.status::text;
    v_actor := COALESCE(NEW.reviewed_by, NEW.requested_by);
    v_role := CASE WHEN NEW.status IN ('approved', 'rejected') THEN 'superadmin' ELSE 'owner' END;

    -- Si el Superadmin aprueba la solicitud, activa la modalidad solicitada de forma atómica
    IF NEW.status = 'approved' THEN
      UPDATE public.venue_payment_settings
      SET active_mode = NEW.requested_mode,
          updated_by = NEW.reviewed_by
      WHERE venue_id = NEW.venue_id;
    END IF;

    INSERT INTO public.audit_logs (venue_id, actor_profile_id, actor_role, action, entity_type, entity_id, before_data, after_data)
    VALUES (
      NEW.venue_id,
      v_actor,
      v_role,
      v_action,
      'venue_payment_mode_requests',
      NEW.id::text,
      jsonb_build_object('previous_mode', OLD.previous_mode, 'status', OLD.status),
      jsonb_build_object(
        'previous_mode', NEW.previous_mode,
        'requested_mode', NEW.requested_mode,
        'status', NEW.status,
        'review_note', NEW.review_note,
        'reviewed_at', NEW.reviewed_at
      )
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_audit_payment_mode_requests
  AFTER INSERT OR UPDATE ON public.venue_payment_mode_requests
  FOR EACH ROW EXECUTE FUNCTION public.audit_payment_mode_request_changes();
