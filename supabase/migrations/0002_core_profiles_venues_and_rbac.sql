-- =============================================================================
-- PandaPay — Migración 0002: Perfiles, Configuración Global, Boliches y RBAC
-- =============================================================================

-- 1. Perfiles de usuarios (1:1 con auth.users)
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text,
  email text,
  phone text,
  avatar_url text,
  global_role public.global_role_enum NOT NULL DEFAULT 'user',
  is_internal_staff boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Garantiza que exista como máximo una única cuenta Superadmin en toda la plataforma
CREATE UNIQUE INDEX idx_profiles_single_superadmin
  ON public.profiles (global_role)
  WHERE global_role = 'superadmin';

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Trigger de registro público: siempre asigna global_role = 'user'
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, phone, global_role, is_internal_staff)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name'),
    NEW.email,
    NEW.phone,
    'user',
    COALESCE((NEW.raw_user_meta_data ->> 'is_internal_staff')::boolean, false)
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- Impide que sesiones no privilegiadas escalen global_role o alteren is_internal_staff
CREATE OR REPLACE FUNCTION public.protect_profile_sensitive_columns()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_jwt_role text := current_setting('request.jwt.claim.role', true);
BEGIN
  IF COALESCE(v_jwt_role, '') <> 'service_role' AND current_user NOT IN ('postgres', 'supabase_admin') THEN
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

CREATE TRIGGER trg_protect_profile_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_sensitive_columns();

-- 2. Configuración global de PandaPay (singleton controlado por Superadmin)
CREATE TABLE public.global_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  default_split_commission_bps integer NOT NULL DEFAULT 0 CHECK (default_split_commission_bps BETWEEN 0 AND 5000),
  commercial_whatsapp_number text CHECK (commercial_whatsapp_number IS NULL OR commercial_whatsapp_number ~ '^[0-9]{8,15}$'),
  maintenance_mode boolean NOT NULL DEFAULT false,
  updated_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_global_settings_updated_at
  BEFORE UPDATE ON public.global_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.global_settings (id, default_split_commission_bps, commercial_whatsapp_number, maintenance_mode)
VALUES (1, 0, NULL, false)
ON CONFLICT (id) DO NOTHING;

-- 3. Boliches / Establecimientos nocturnos
CREATE TABLE public.venues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) >= 2),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  venue_code text NOT NULL UNIQUE CHECK (venue_code ~ '^[A-Z0-9]{4,12}$'),
  description text,
  logo_url text,
  cover_url text,
  address text,
  city text,
  location geography(Point, 4326),
  status public.venue_status_enum NOT NULL DEFAULT 'active',
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_venues_status ON public.venues (status);
CREATE INDEX idx_venues_location_gist ON public.venues USING GIST (location);

CREATE TRIGGER trg_venues_updated_at
  BEFORE UPDATE ON public.venues
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Membresías de equipo por boliche
CREATE TABLE public.venue_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role public.venue_role_enum NOT NULL,
  username text,
  status public.membership_status_enum NOT NULL DEFAULT 'active',
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_venue_memberships_venue_profile UNIQUE (venue_id, profile_id),
  CONSTRAINT uq_venue_memberships_id_venue UNIQUE (id, venue_id),
  CONSTRAINT chk_venue_memberships_staff_username CHECK (
    (role IN ('bar_staff', 'door_staff') AND username IS NOT NULL AND username ~ '^[a-z0-9._-]{3,32}$')
    OR (role IN ('owner', 'manager') AND (username IS NULL OR username ~ '^[a-z0-9._-]{3,32}$'))
  )
);

CREATE UNIQUE INDEX idx_venue_memberships_unique_username
  ON public.venue_memberships (venue_id, lower(username))
  WHERE username IS NOT NULL;

CREATE INDEX idx_venue_memberships_profile_active
  ON public.venue_memberships (profile_id, status);

CREATE TRIGGER trg_venue_memberships_updated_at
  BEFORE UPDATE ON public.venue_memberships
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Permisos individuales por checkbox para Encargados
CREATE TABLE public.membership_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
  membership_id uuid NOT NULL,
  permission_key text NOT NULL CHECK (
    permission_key IN (
      'sales.view',
      'prices.edit',
      'products.manage',
      'presales.manage',
      'tickets.manage',
      'staff.manage',
      'reports.view',
      'audits.view'
    )
  ),
  granted_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_membership_permissions_key UNIQUE (membership_id, permission_key),
  CONSTRAINT fk_membership_permissions_same_venue
    FOREIGN KEY (membership_id, venue_id)
    REFERENCES public.venue_memberships(id, venue_id)
    ON DELETE CASCADE
);

CREATE INDEX idx_membership_permissions_venue
  ON public.membership_permissions (venue_id, membership_id);
