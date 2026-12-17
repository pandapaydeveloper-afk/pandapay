-- =============================================================================
-- PandaPay — Migración 0001: Extensiones y Tipos Base
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

-- Roles globales del sistema
CREATE TYPE public.global_role_enum AS ENUM ('superadmin', 'user');

-- Estado operativo del boliche
CREATE TYPE public.venue_status_enum AS ENUM ('active', 'suspended');

-- Roles dentro de un boliche
CREATE TYPE public.venue_role_enum AS ENUM ('owner', 'manager', 'bar_staff', 'door_staff');

-- Estado de membresía de equipo
CREATE TYPE public.membership_status_enum AS ENUM ('active', 'suspended');

-- Modalidades de cobro soportadas
CREATE TYPE public.payment_mode_enum AS ENUM ('split', 'centralized');

-- Estado del consentimiento Split en Mercado Pago
CREATE TYPE public.mp_consent_status_enum AS ENUM ('not_linked', 'pending', 'active', 'revoked');

-- Estado de solicitudes de cambio de modalidad de cobro
CREATE TYPE public.payment_mode_request_status_enum AS ENUM ('pending', 'approved', 'rejected', 'cancelled');

-- Estrategia de publicación de fechas recurrentes
CREATE TYPE public.event_release_mode_enum AS ENUM ('weekly', 'advance');

-- Estado de un evento/fecha
CREATE TYPE public.event_status_enum AS ENUM ('draft', 'published', 'sold_out', 'finished', 'cancelled');

-- Estado de una orden de compra
CREATE TYPE public.order_status_enum AS ENUM ('pending', 'paid', 'failed', 'expired', 'refunded');

-- Tipo de ítem en orden (catálogo vs entrada)
CREATE TYPE public.item_type_enum AS ENUM ('ticket', 'product');

-- Tipo de pase QR emitido (puerta vs barra)
CREATE TYPE public.qr_pass_type_enum AS ENUM ('ticket', 'consumption');

-- Estado de un QR individual (1 único uso)
CREATE TYPE public.qr_pass_status_enum AS ENUM ('active', 'used', 'revoked', 'expired');

-- Resultado de intento de validación QR
CREATE TYPE public.qr_validation_result_enum AS ENUM (
  'approved',
  'rejected_already_used',
  'rejected_wrong_venue',
  'rejected_wrong_role',
  'rejected_invalid_time',
  'rejected_revoked'
);

-- Tipo de movimiento en el ledger del boliche
CREATE TYPE public.ledger_entry_type_enum AS ENUM ('sale_credit', 'refund_debit', 'payout_debit');

-- Estado de liquidación financiera
CREATE TYPE public.settlement_status_enum AS ENUM ('settled_via_split', 'pending_transfer', 'transferred');

-- Estado de transferencia manual (Cobro Centralizado)
CREATE TYPE public.payout_status_enum AS ENUM ('pending', 'completed', 'cancelled');

-- Función utilitaria reutilizable para mantener updated_at actualizado
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;
