-- =============================================================================
-- PandaPay — Migración 0012: RPC Transaccional de Liquidaciones Manuales (< 24 h)
-- =============================================================================

-- Liquida atómicamente todas las ventas centralizadas pendientes hasta p_up_to,
-- evitando doble liquidación o inclusión parcial ante ventas concurrentes.
CREATE OR REPLACE FUNCTION public.register_centralized_payout(
  p_venue_id uuid,
  p_superadmin_id uuid,
  p_transfer_reference text,
  p_receipt_url text DEFAULT NULL,
  p_notes text DEFAULT NULL,
  p_up_to timestamptz DEFAULT now()
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_entry_ids uuid[];
  v_pending_sum integer := 0;
  v_entry_count integer := 0;
  v_covered_from timestamptz;
  v_covered_to timestamptz;
  v_payout_id uuid;
BEGIN
  IF length(trim(COALESCE(p_transfer_reference, ''))) < 3 THEN
    RAISE EXCEPTION 'La referencia de transferencia debe tener al menos 3 caracteres.';
  END IF;

  SELECT
    COALESCE(array_agg(locked.id), ARRAY[]::uuid[]),
    COALESCE(SUM(locked.net_to_venue_cents), 0),
    COUNT(*),
    MIN(locked.created_at),
    MAX(locked.created_at)
  INTO v_entry_ids, v_pending_sum, v_entry_count, v_covered_from, v_covered_to
  FROM (
    SELECT id, net_to_venue_cents, created_at
    FROM public.venue_ledger_entries
    WHERE venue_id = p_venue_id
      AND payment_mode = 'centralized'
      AND entry_type = 'sale_credit'
      AND settlement_status = 'pending_transfer'
      AND payout_id IS NULL
      AND created_at <= p_up_to
    FOR UPDATE
  ) AS locked;

  IF v_entry_count = 0 OR v_pending_sum <= 0 THEN
    RAISE EXCEPTION 'Este boliche no tiene saldo centralizado pendiente para liquidar.';
  END IF;

  INSERT INTO public.venue_payouts (
    venue_id,
    total_transferred_cents,
    covered_from,
    covered_to,
    transfer_reference,
    receipt_url,
    status,
    executed_by_superadmin_id,
    transferred_at,
    notes
  )
  VALUES (
    p_venue_id,
    v_pending_sum,
    v_covered_from,
    v_covered_to,
    trim(p_transfer_reference),
    NULLIF(trim(COALESCE(p_receipt_url, '')), ''),
    'completed',
    p_superadmin_id,
    now(),
    NULLIF(trim(COALESCE(p_notes, '')), '')
  )
  RETURNING id INTO v_payout_id;

  UPDATE public.venue_ledger_entries
  SET settlement_status = 'transferred',
      payout_id = v_payout_id
  WHERE id = ANY(v_entry_ids);

  INSERT INTO public.venue_ledger_entries (
    venue_id,
    payout_id,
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
    p_venue_id,
    v_payout_id,
    'centralized',
    'payout_debit',
    0,
    0,
    0,
    0,
    -v_pending_sum,
    'transferred'
  );

  RETURN jsonb_build_object(
    'payout_id', v_payout_id,
    'venue_id', p_venue_id,
    'total_transferred_cents', v_pending_sum,
    'entries_settled', v_entry_count,
    'covered_from', v_covered_from,
    'covered_to', v_covered_to
  );
END;
$$;

REVOKE ALL ON FUNCTION public.register_centralized_payout(uuid, uuid, text, text, text, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_centralized_payout(uuid, uuid, text, text, text, timestamptz)
  TO service_role;
