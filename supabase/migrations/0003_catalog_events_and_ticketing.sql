-- =============================================================================
-- PandaPay — Migración 0003: Catálogo de Consumiciones, Eventos y Preventas
-- =============================================================================

-- 1. Categorías de productos (Consumiciones)
CREATE TABLE public.product_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) >= 2),
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_product_categories_id_venue UNIQUE (id, venue_id)
);

CREATE INDEX idx_product_categories_venue_sort
  ON public.product_categories (venue_id, sort_order);

CREATE TRIGGER trg_product_categories_updated_at
  BEFORE UPDATE ON public.product_categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Productos / Consumiciones
CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
  category_id uuid,
  name text NOT NULL CHECK (length(trim(name)) >= 2),
  description text,
  image_url text,
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  is_available boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_products_id_venue UNIQUE (id, venue_id),
  CONSTRAINT fk_products_category_same_venue
    FOREIGN KEY (category_id, venue_id)
    REFERENCES public.product_categories(id, venue_id)
    ON DELETE SET NULL
);

CREATE INDEX idx_products_venue_available
  ON public.products (venue_id, is_available, sort_order);

CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Plantillas de noches recurrentes (ej. todos los sábados)
CREATE TABLE public.event_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) >= 2),
  day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  release_mode public.event_release_mode_enum NOT NULL DEFAULT 'weekly',
  advance_days integer NOT NULL DEFAULT 7 CHECK (advance_days BETWEEN 1 AND 180),
  default_doors_open_time time NOT NULL,
  default_doors_close_time time NOT NULL,
  default_tiers_config jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_event_templates_id_venue UNIQUE (id, venue_id)
);

CREATE INDEX idx_event_templates_venue_active
  ON public.event_templates (venue_id, is_active);

CREATE TRIGGER trg_event_templates_updated_at
  BEFORE UPDATE ON public.event_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Eventos / Fechas específicas (puntuales o generadas desde plantillas)
CREATE TABLE public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
  template_id uuid,
  title text NOT NULL CHECK (length(trim(title)) >= 2),
  description text,
  event_date date NOT NULL,
  doors_open_at timestamptz NOT NULL,
  doors_close_at timestamptz NOT NULL,
  status public.event_status_enum NOT NULL DEFAULT 'draft',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_events_id_venue UNIQUE (id, venue_id),
  CONSTRAINT chk_events_doors_window CHECK (doors_close_at > doors_open_at),
  CONSTRAINT fk_events_template_same_venue
    FOREIGN KEY (template_id, venue_id)
    REFERENCES public.event_templates(id, venue_id)
    ON DELETE SET NULL
);

CREATE INDEX idx_events_venue_date_status
  ON public.events (venue_id, event_date, status);

CREATE TRIGGER trg_events_updated_at
  BEFORE UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Tipos de entradas por fecha/evento con horario de ingreso
CREATE TABLE public.ticket_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
  event_id uuid NOT NULL,
  name text NOT NULL CHECK (length(trim(name)) >= 2),
  description text,
  total_capacity integer NOT NULL CHECK (total_capacity > 0),
  entry_valid_from timestamptz NOT NULL,
  entry_valid_until timestamptz NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_ticket_types_id_venue UNIQUE (id, venue_id),
  CONSTRAINT chk_ticket_types_entry_window CHECK (entry_valid_until > entry_valid_from),
  CONSTRAINT fk_ticket_types_event_same_venue
    FOREIGN KEY (event_id, venue_id)
    REFERENCES public.events(id, venue_id)
    ON DELETE CASCADE
);

CREATE INDEX idx_ticket_types_venue_event
  ON public.ticket_types (venue_id, event_id, is_active);

CREATE TRIGGER trg_ticket_types_updated_at
  BEFORE UPDATE ON public.ticket_types
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. Tandas de preventa (precios, cupos y fechas de inicio/fin)
CREATE TABLE public.presale_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
  ticket_type_id uuid NOT NULL,
  name text NOT NULL CHECK (length(trim(name)) >= 2),
  batch_order integer NOT NULL CHECK (batch_order >= 1),
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  stock_total integer NOT NULL CHECK (stock_total >= 0),
  stock_reserved integer NOT NULL DEFAULT 0 CHECK (stock_reserved >= 0),
  stock_sold integer NOT NULL DEFAULT 0 CHECK (stock_sold >= 0),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_presale_batches_order UNIQUE (ticket_type_id, batch_order),
  CONSTRAINT chk_presale_batches_stock CHECK (stock_reserved + stock_sold <= stock_total),
  CONSTRAINT chk_presale_batches_window CHECK (ends_at > starts_at),
  CONSTRAINT fk_presale_batches_ticket_same_venue
    FOREIGN KEY (ticket_type_id, venue_id)
    REFERENCES public.ticket_types(id, venue_id)
    ON DELETE CASCADE
);

CREATE INDEX idx_presale_batches_venue_active_window
  ON public.presale_batches (venue_id, ticket_type_id, is_active, starts_at, ends_at);

CREATE TRIGGER trg_presale_batches_updated_at
  BEFORE UPDATE ON public.presale_batches
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
