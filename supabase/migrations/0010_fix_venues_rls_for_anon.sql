-- =============================================================================
-- PandaPay — Migración 0010: Desacoplar política pública de venues respecto de venue_memberships
-- =============================================================================
-- Evita que la evaluación RLS sobre public.venues para visitantes anónimos (anon)
-- requiera privilegio SELECT directo sobre public.venue_memberships.

CREATE OR REPLACE FUNCTION public.has_active_membership_any_status(p_venue_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.venue_memberships vm
    WHERE vm.venue_id = p_venue_id
      AND vm.profile_id = auth.uid()
      AND vm.status = 'active'
  );
$$;

GRANT EXECUTE ON FUNCTION public.has_active_membership_any_status(uuid)
  TO anon, authenticated, service_role;

DROP POLICY IF EXISTS venues_select_active_or_member_or_superadmin ON public.venues;

CREATE POLICY venues_select_active_or_member_or_superadmin ON public.venues
  FOR SELECT USING (
    status = 'active'
    OR public.is_superadmin()
    OR (auth.uid() IS NOT NULL AND public.has_active_membership_any_status(id))
  );
