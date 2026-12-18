-- =============================================================================
-- PandaPay — Migración 0014: Cancelación en Barra sin Eliminar QR (Revierte a 'active')
-- =============================================================================

ALTER TYPE public.qr_validation_result_enum ADD VALUE IF NOT EXISTS 'preparing_cancelled';

CREATE OR REPLACE FUNCTION public.cancel_bar_qr_preparation_atomic(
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
BEGIN
  IF p_staff_role <> 'bar_staff' THEN
    RETURN jsonb_build_object(
      'approved', false,
      'result', 'rejected_wrong_role',
      'message', 'Solo el personal de barra puede cancelar entregas en curso.'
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

  SELECT full_name INTO v_buyer
  FROM public.profiles
  WHERE id = v_pass.buyer_id;

  IF v_pass.status::text = 'used' THEN
    RETURN jsonb_build_object(
      'approved', false,
      'result', 'rejected_already_used',
      'label', v_pass.label_snapshot,
      'customer_name', COALESCE(v_buyer.full_name, 'Cliente PandaPay'),
      'pickup_pin', v_pass.pickup_pin,
      'used_at', v_pass.used_at,
      'message', 'Este QR ya fue entregado y consumido, no puede cancelarse.'
    );
  END IF;

  IF v_pass.status::text = 'active' THEN
    RETURN jsonb_build_object(
      'approved', true,
      'result', 'preparing_cancelled',
      'stage', 'active',
      'qr_pass_id', v_pass.id,
      'label', v_pass.label_snapshot,
      'pickup_pin', v_pass.pickup_pin,
      'customer_name', COALESCE(v_buyer.full_name, 'Cliente PandaPay'),
      'message', 'ENTREGA CANCELADA — QR DISPONIBLE PARA OTRA BARRA'
    );
  END IF;

  IF v_pass.status::text <> 'preparing' THEN
    RETURN jsonb_build_object(
      'approved', false,
      'result', 'rejected_revoked',
      'label', v_pass.label_snapshot,
      'message', 'Esta consumición se encuentra revocada o vencida.'
    );
  END IF;

  -- Revierte el pase a 'active' sin borrarlo ni invalidar su PIN/token para otra barra
  UPDATE public.qr_passes
  SET status = 'active'::public.qr_pass_status_enum,
      preparing_started_at = NULL,
      preparing_by_membership_id = NULL
  WHERE id = v_pass.id;

  INSERT INTO public.qr_validations (
    venue_id, qr_pass_id, staff_membership_id, staff_role_snapshot, result, validated_at
  )
  VALUES (
    v_pass.venue_id,
    v_pass.id,
    p_staff_membership_id,
    p_staff_role,
    'preparing_cancelled'::public.qr_validation_result_enum,
    p_now
  );

  RETURN jsonb_build_object(
    'approved', true,
    'result', 'preparing_cancelled',
    'stage', 'active',
    'qr_pass_id', v_pass.id,
    'pass_type', v_pass.pass_type,
    'label', v_pass.label_snapshot,
    'pickup_pin', v_pass.pickup_pin,
    'customer_name', COALESCE(v_buyer.full_name, 'Cliente PandaPay'),
    'message', 'ENTREGA CANCELADA — QR DISPONIBLE PARA OTRA BARRA'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_bar_qr_preparation_atomic(uuid, uuid, uuid, public.venue_role_enum, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_bar_qr_preparation_atomic(uuid, uuid, uuid, public.venue_role_enum, timestamptz)
  TO service_role;
