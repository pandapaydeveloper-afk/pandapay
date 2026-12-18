-- =============================================================================
-- PandaPay — Migración 0009: Búsqueda PostGIS por cercanía, Storage y recurrencia
-- =============================================================================

-- 1. Índice único para evitar duplicar fechas al materializar plantillas recurrentes
CREATE UNIQUE INDEX IF NOT EXISTS idx_events_unique_template_date
  ON public.events (template_id, event_date)
  WHERE template_id IS NOT NULL;

-- 2. Función PostGIS para descubrir boliches activos por cercanía y texto
CREATE OR REPLACE FUNCTION public.search_nearby_venues(
  p_lat double precision DEFAULT NULL,
  p_lng double precision DEFAULT NULL,
  p_radius_meters integer DEFAULT 50000,
  p_search text DEFAULT NULL,
  p_only_within_radius boolean DEFAULT false
)
RETURNS TABLE (
  id uuid,
  name text,
  slug text,
  venue_code text,
  description text,
  logo_url text,
  cover_url text,
  address text,
  city text,
  distance_meters double precision
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
  WITH origin AS (
    SELECT CASE
      WHEN p_lat IS NOT NULL AND p_lng IS NOT NULL
        THEN ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography
      ELSE NULL
    END AS pt
  )
  SELECT
    v.id,
    v.name,
    v.slug,
    v.venue_code,
    v.description,
    v.logo_url,
    v.cover_url,
    v.address,
    v.city,
    CASE
      WHEN o.pt IS NOT NULL AND v.location IS NOT NULL
        THEN ST_Distance(v.location, o.pt)
      ELSE NULL
    END AS distance_meters
  FROM public.venues v
  CROSS JOIN origin o
  WHERE v.status = 'active'
    AND (
      p_search IS NULL
      OR length(trim(p_search)) = 0
      OR v.name ILIKE '%' || trim(p_search) || '%'
      OR COALESCE(v.city, '') ILIKE '%' || trim(p_search) || '%'
      OR COALESCE(v.address, '') ILIKE '%' || trim(p_search) || '%'
    )
    AND (
      o.pt IS NULL
      OR (v.location IS NOT NULL AND ST_DWithin(v.location, o.pt, GREATEST(p_radius_meters, 500)))
      OR (NOT p_only_within_radius AND v.location IS NULL)
    )
  ORDER BY
    CASE
      WHEN o.pt IS NOT NULL AND v.location IS NOT NULL THEN 0
      ELSE 1
    END ASC,
    distance_meters ASC NULLS LAST,
    v.name ASC
  LIMIT 60;
$$;

GRANT EXECUTE ON FUNCTION public.search_nearby_venues(double precision, double precision, integer, text, boolean)
  TO anon, authenticated, service_role;

-- 3. Permitir a dueños y personal autorizado actualizar imágenes existentes en venue-assets
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'storage_venue_assets_tenant_update'
  ) THEN
    CREATE POLICY storage_venue_assets_tenant_update ON storage.objects
      FOR UPDATE USING (
        bucket_id = 'venue-assets'
        AND (
          public.is_superadmin()
          OR (
            (storage.foldername(name))[1] = 'venues'
            AND (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            AND (
              public.is_venue_owner(((storage.foldername(name))[2])::uuid)
              OR public.has_venue_permission(((storage.foldername(name))[2])::uuid, 'products.manage')
            )
          )
        )
      )
      WITH CHECK (
        bucket_id = 'venue-assets'
        AND (
          public.is_superadmin()
          OR (
            (storage.foldername(name))[1] = 'venues'
            AND (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            AND (
              public.is_venue_owner(((storage.foldername(name))[2])::uuid)
              OR public.has_venue_permission(((storage.foldername(name))[2])::uuid, 'products.manage')
            )
          )
        )
      );
  END IF;
END $$;
