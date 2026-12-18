-- =============================================================================
-- PandaPay — Migración 0007: Privilegios explícitos de esquema, tablas y funciones
-- =============================================================================
-- Asegura que PostgREST (anon, authenticated y service_role) cuente con los
-- permisos de tabla/función requeridos manteniendo principio de mínimo privilegio
-- y control estricto fila por fila mediante RLS.

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- 1. Acceso completo para service_role (exclusivo del servidor, BYPASSRLS)
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- 2. Acceso para usuarios autenticados (todo acceso queda filtrado por políticas RLS)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;

-- Defensa en profundidad sobre bitácora inmutable
REVOKE UPDATE, DELETE ON public.audit_logs FROM anon, authenticated;

-- 3. Acceso mínimo de solo lectura pública para visitantes anónimos (filtrado por RLS)
GRANT SELECT ON
  public.venues,
  public.product_categories,
  public.products,
  public.events,
  public.ticket_types,
  public.presale_batches
TO anon;

GRANT EXECUTE ON FUNCTION
  public.is_superadmin(),
  public.is_venue_member(uuid),
  public.is_venue_owner(uuid),
  public.has_venue_role(uuid, public.venue_role_enum[]),
  public.has_venue_permission(uuid, text)
TO anon, authenticated;

-- 4. Privilegios por defecto para futuras migraciones
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role;
