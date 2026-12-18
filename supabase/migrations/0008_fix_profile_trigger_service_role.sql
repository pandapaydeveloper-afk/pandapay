-- =============================================================================
-- PandaPay — Migración 0008: Reconocer service_role en trigger de profiles
-- =============================================================================
-- PostgREST v12+ y las llaves sb_secret_* operan con current_user = 'service_role'
-- y/o auth.role() = 'service_role' sin poblar necesariamente el GUC legacy
-- request.jwt.claim.role. Esta migración corrige la detección manteniendo la
-- protección anti-escalación para usuarios normales y re-habilita RLS y trigger.

CREATE OR REPLACE FUNCTION public.protect_profile_sensitive_columns()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_jwt_role text := COALESCE(
    NULLIF(current_setting('request.jwt.claim.role', true), ''),
    NULLIF(auth.role(), '')
  );
BEGIN
  IF COALESCE(v_jwt_role, '') <> 'service_role'
     AND current_user NOT IN ('postgres', 'supabase_admin', 'service_role') THEN
    IF NEW.global_role IS DISTINCT FROM OLD.global_role THEN
      RAISE EXCEPTION 'No autorizado a modificar global_role';
    END IF;
    IF NEW.is_internal_staff IS DISTINCT FROM OLD.is_internal_staff THEN
      RAISE EXCEPTION 'No autorizado a modificar is_internal_staff';
    END IF;
    IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
      RAISE EXCEPTION 'No autorizado a modificar is_active';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE TRIGGER trg_protect_profile_columns;
