-- =============================================================================
-- PandaPay — Migración 0006: Funciones de Autorización, RLS Multi-Tenant y Storage
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Funciones helper SECURITY DEFINER (evaluadas con search_path seguro)
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_superadmin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.global_role = 'superadmin'
      AND p.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_venue_member(p_venue_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.venue_memberships vm
    JOIN public.venues v ON v.id = vm.venue_id
    JOIN public.profiles p ON p.id = vm.profile_id
    WHERE vm.venue_id = p_venue_id
      AND vm.profile_id = auth.uid()
      AND vm.status = 'active'
      AND v.status = 'active'
      AND p.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_venue_owner(p_venue_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.venue_memberships vm
    JOIN public.profiles p ON p.id = vm.profile_id
    WHERE vm.venue_id = p_venue_id
      AND vm.profile_id = auth.uid()
      AND vm.role = 'owner'
      AND vm.status = 'active'
      AND p.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.has_venue_role(p_venue_id uuid, p_roles public.venue_role_enum[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.venue_memberships vm
    JOIN public.venues v ON v.id = vm.venue_id
    JOIN public.profiles p ON p.id = vm.profile_id
    WHERE vm.venue_id = p_venue_id
      AND vm.profile_id = auth.uid()
      AND vm.role = ANY (p_roles)
      AND vm.status = 'active'
      AND v.status = 'active'
      AND p.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.has_venue_permission(p_venue_id uuid, p_permission text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT public.is_superadmin()
    OR public.is_venue_owner(p_venue_id)
    OR EXISTS (
      SELECT 1
      FROM public.venue_memberships vm
      JOIN public.venues v ON v.id = vm.venue_id
      JOIN public.profiles p ON p.id = vm.profile_id
      JOIN public.membership_permissions mp ON mp.membership_id = vm.id AND mp.venue_id = vm.venue_id
      WHERE vm.venue_id = p_venue_id
        AND vm.profile_id = auth.uid()
        AND vm.role = 'manager'
        AND vm.status = 'active'
        AND v.status = 'active'
        AND p.is_active = true
        AND mp.permission_key = p_permission
    );
$$;

-- -----------------------------------------------------------------------------
-- 2. Habilitar RLS obligatorio en las 20 tablas
-- -----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.global_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venue_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membership_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.presale_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_passes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_validations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venue_payment_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venue_payment_mode_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venue_payouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venue_ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 3. Políticas RLS por tabla
-- -----------------------------------------------------------------------------

-- PROFILES
CREATE POLICY profiles_select_own_or_superadmin ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.is_superadmin());

CREATE POLICY profiles_update_own_or_superadmin ON public.profiles
  FOR UPDATE USING (id = auth.uid() OR public.is_superadmin())
  WITH CHECK (id = auth.uid() OR public.is_superadmin());

-- GLOBAL SETTINGS
CREATE POLICY global_settings_select_authenticated ON public.global_settings
  FOR SELECT USING (auth.uid() IS NOT NULL);

CREATE POLICY global_settings_superadmin_all ON public.global_settings
  FOR ALL USING (public.is_superadmin())
  WITH CHECK (public.is_superadmin());

-- VENUES
CREATE POLICY venues_select_active_or_member_or_superadmin ON public.venues
  FOR SELECT USING (
    status = 'active'
    OR public.is_superadmin()
    OR EXISTS (
      SELECT 1 FROM public.venue_memberships vm
      WHERE vm.venue_id = venues.id AND vm.profile_id = auth.uid() AND vm.status = 'active'
    )
  );

CREATE POLICY venues_superadmin_insert ON public.venues
  FOR INSERT WITH CHECK (public.is_superadmin());

CREATE POLICY venues_update_owner_or_superadmin ON public.venues
  FOR UPDATE USING (public.is_superadmin() OR public.is_venue_owner(id))
  WITH CHECK (public.is_superadmin() OR public.is_venue_owner(id));

CREATE POLICY venues_superadmin_delete ON public.venues
  FOR DELETE USING (public.is_superadmin());

-- VENUE MEMBERSHIPS
CREATE POLICY venue_memberships_select ON public.venue_memberships
  FOR SELECT USING (
    profile_id = auth.uid()
    OR public.has_venue_permission(venue_id, 'staff.manage')
  );

CREATE POLICY venue_memberships_insert ON public.venue_memberships
  FOR INSERT WITH CHECK (
    public.is_superadmin()
    OR (public.is_venue_owner(venue_id) AND role <> 'owner')
    OR (public.has_venue_permission(venue_id, 'staff.manage') AND role IN ('bar_staff', 'door_staff'))
  );

CREATE POLICY venue_memberships_update ON public.venue_memberships
  FOR UPDATE USING (
    public.is_superadmin()
    OR (public.is_venue_owner(venue_id) AND role <> 'owner')
    OR (public.has_venue_permission(venue_id, 'staff.manage') AND role IN ('bar_staff', 'door_staff'))
  )
  WITH CHECK (
    public.is_superadmin()
    OR (public.is_venue_owner(venue_id) AND role <> 'owner')
    OR (public.has_venue_permission(venue_id, 'staff.manage') AND role IN ('bar_staff', 'door_staff'))
  );

CREATE POLICY venue_memberships_delete ON public.venue_memberships
  FOR DELETE USING (
    public.is_superadmin()
    OR (public.is_venue_owner(venue_id) AND role <> 'owner')
  );

-- MEMBERSHIP PERMISSIONS
CREATE POLICY membership_permissions_select ON public.membership_permissions
  FOR SELECT USING (
    public.has_venue_permission(venue_id, 'staff.manage')
    OR EXISTS (
      SELECT 1 FROM public.venue_memberships vm
      WHERE vm.id = membership_permissions.membership_id
        AND vm.profile_id = auth.uid()
        AND vm.status = 'active'
    )
  );

CREATE POLICY membership_permissions_manage_owner_or_superadmin ON public.membership_permissions
  FOR ALL USING (public.is_superadmin() OR public.is_venue_owner(venue_id))
  WITH CHECK (public.is_superadmin() OR public.is_venue_owner(venue_id));

-- PRODUCT CATEGORIES
CREATE POLICY product_categories_select_public_or_venue ON public.product_categories
  FOR SELECT USING (
    (is_active = true AND EXISTS (SELECT 1 FROM public.venues v WHERE v.id = venue_id AND v.status = 'active'))
    OR public.is_venue_member(venue_id)
    OR public.is_superadmin()
  );

CREATE POLICY product_categories_manage ON public.product_categories
  FOR ALL USING (public.has_venue_permission(venue_id, 'products.manage'))
  WITH CHECK (public.has_venue_permission(venue_id, 'products.manage'));

-- PRODUCTS
CREATE POLICY products_select_public_or_venue ON public.products
  FOR SELECT USING (
    (is_available = true AND EXISTS (SELECT 1 FROM public.venues v WHERE v.id = venue_id AND v.status = 'active'))
    OR public.is_venue_member(venue_id)
    OR public.is_superadmin()
  );

CREATE POLICY products_insert_delete ON public.products
  FOR INSERT WITH CHECK (public.has_venue_permission(venue_id, 'products.manage'));

CREATE POLICY products_update ON public.products
  FOR UPDATE USING (
    public.has_venue_permission(venue_id, 'products.manage')
    OR public.has_venue_permission(venue_id, 'prices.edit')
  )
  WITH CHECK (
    public.has_venue_permission(venue_id, 'products.manage')
    OR public.has_venue_permission(venue_id, 'prices.edit')
  );

CREATE POLICY products_delete ON public.products
  FOR DELETE USING (public.has_venue_permission(venue_id, 'products.manage'));

-- EVENT TEMPLATES
CREATE POLICY event_templates_select ON public.event_templates
  FOR SELECT USING (public.has_venue_permission(venue_id, 'tickets.manage') OR public.has_venue_permission(venue_id, 'presales.manage'));

CREATE POLICY event_templates_manage ON public.event_templates
  FOR ALL USING (public.has_venue_permission(venue_id, 'tickets.manage'))
  WITH CHECK (public.has_venue_permission(venue_id, 'tickets.manage'));

-- EVENTS
CREATE POLICY events_select_published_or_venue ON public.events
  FOR SELECT USING (
    (status IN ('published', 'sold_out') AND EXISTS (SELECT 1 FROM public.venues v WHERE v.id = venue_id AND v.status = 'active'))
    OR public.is_venue_member(venue_id)
    OR public.is_superadmin()
  );

CREATE POLICY events_manage ON public.events
  FOR ALL USING (public.has_venue_permission(venue_id, 'tickets.manage'))
  WITH CHECK (public.has_venue_permission(venue_id, 'tickets.manage'));

-- TICKET TYPES
CREATE POLICY ticket_types_select_public_or_venue ON public.ticket_types
  FOR SELECT USING (
    (is_active = true AND EXISTS (
      SELECT 1 FROM public.events e
      JOIN public.venues v ON v.id = e.venue_id
      WHERE e.id = ticket_types.event_id AND e.status IN ('published', 'sold_out') AND v.status = 'active'
    ))
    OR public.is_venue_member(venue_id)
    OR public.is_superadmin()
  );

CREATE POLICY ticket_types_manage ON public.ticket_types
  FOR ALL USING (public.has_venue_permission(venue_id, 'tickets.manage'))
  WITH CHECK (public.has_venue_permission(venue_id, 'tickets.manage'));

-- PRESALE BATCHES
CREATE POLICY presale_batches_select_public_or_venue ON public.presale_batches
  FOR SELECT USING (
    (is_active = true AND EXISTS (
      SELECT 1 FROM public.ticket_types tt
      JOIN public.events e ON e.id = tt.event_id
      JOIN public.venues v ON v.id = e.venue_id
      WHERE tt.id = presale_batches.ticket_type_id AND e.status IN ('published', 'sold_out') AND v.status = 'active'
    ))
    OR public.is_venue_member(venue_id)
    OR public.is_superadmin()
  );

CREATE POLICY presale_batches_manage ON public.presale_batches
  FOR ALL USING (
    public.has_venue_permission(venue_id, 'presales.manage')
    OR public.has_venue_permission(venue_id, 'tickets.manage')
  )
  WITH CHECK (
    public.has_venue_permission(venue_id, 'presales.manage')
    OR public.has_venue_permission(venue_id, 'tickets.manage')
  );

-- ORDERS & ORDER ITEMS
CREATE POLICY orders_select_buyer_or_venue_sales ON public.orders
  FOR SELECT USING (
    buyer_id = auth.uid()
    OR public.has_venue_permission(venue_id, 'sales.view')
  );

CREATE POLICY orders_superadmin_all ON public.orders
  FOR ALL USING (public.is_superadmin())
  WITH CHECK (public.is_superadmin());

CREATE POLICY order_items_select_buyer_or_venue_sales ON public.order_items
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_items.order_id AND o.buyer_id = auth.uid())
    OR public.has_venue_permission(venue_id, 'sales.view')
  );

CREATE POLICY order_items_superadmin_all ON public.order_items
  FOR ALL USING (public.is_superadmin())
  WITH CHECK (public.is_superadmin());

-- QR PASSES (Aislamiento estricto por comprador, boliche y tipo según rol staff)
CREATE POLICY qr_passes_select_scoped ON public.qr_passes
  FOR SELECT USING (
    buyer_id = auth.uid()
    OR public.has_venue_permission(venue_id, 'sales.view')
    OR (pass_type = 'ticket' AND public.has_venue_role(venue_id, ARRAY['door_staff']::public.venue_role_enum[]))
    OR (pass_type = 'consumption' AND public.has_venue_role(venue_id, ARRAY['bar_staff']::public.venue_role_enum[]))
  );

CREATE POLICY qr_passes_superadmin_all ON public.qr_passes
  FOR ALL USING (public.is_superadmin())
  WITH CHECK (public.is_superadmin());

-- QR VALIDATIONS
CREATE POLICY qr_validations_select_scoped ON public.qr_validations
  FOR SELECT USING (
    public.has_venue_permission(venue_id, 'audits.view')
    OR public.has_venue_permission(venue_id, 'sales.view')
    OR EXISTS (
      SELECT 1 FROM public.venue_memberships vm
      WHERE vm.id = qr_validations.staff_membership_id
        AND vm.profile_id = auth.uid()
        AND vm.status = 'active'
    )
  );

CREATE POLICY qr_validations_insert_staff_role_enforced ON public.qr_validations
  FOR INSERT WITH CHECK (
    public.is_superadmin()
    OR EXISTS (
      SELECT 1
      FROM public.venue_memberships vm
      JOIN public.qr_passes qp ON qp.id = qr_validations.qr_pass_id AND qp.venue_id = qr_validations.venue_id
      WHERE vm.id = qr_validations.staff_membership_id
        AND vm.venue_id = qr_validations.venue_id
        AND vm.profile_id = auth.uid()
        AND vm.status = 'active'
        AND vm.role = qr_validations.staff_role_snapshot
        AND (
          (vm.role = 'door_staff' AND qp.pass_type = 'ticket')
          OR (vm.role = 'bar_staff' AND qp.pass_type = 'consumption')
        )
    )
  );

-- VENUE PAYMENT SETTINGS (Dueño solo lectura; Superadmin modifica habilitaciones y comisiones)
CREATE POLICY venue_payment_settings_select ON public.venue_payment_settings
  FOR SELECT USING (public.is_superadmin() OR public.is_venue_owner(venue_id));

CREATE POLICY venue_payment_settings_superadmin_write ON public.venue_payment_settings
  FOR ALL USING (public.is_superadmin())
  WITH CHECK (public.is_superadmin());

-- VENUE PAYMENT MODE REQUESTS (Dueño solicita; Superadmin aprueba/rechaza)
CREATE POLICY venue_payment_mode_requests_select ON public.venue_payment_mode_requests
  FOR SELECT USING (public.is_superadmin() OR public.is_venue_owner(venue_id));

CREATE POLICY venue_payment_mode_requests_insert_owner ON public.venue_payment_mode_requests
  FOR INSERT WITH CHECK (
    public.is_venue_owner(venue_id)
    AND requested_by = auth.uid()
    AND status = 'pending'
  );

CREATE POLICY venue_payment_mode_requests_update_superadmin ON public.venue_payment_mode_requests
  FOR UPDATE USING (public.is_superadmin())
  WITH CHECK (public.is_superadmin());

-- VENUE PAYOUTS & LEDGER ENTRIES
CREATE POLICY venue_payouts_select ON public.venue_payouts
  FOR SELECT USING (
    public.is_superadmin()
    OR public.is_venue_owner(venue_id)
    OR public.has_venue_permission(venue_id, 'reports.view')
  );

CREATE POLICY venue_payouts_superadmin_write ON public.venue_payouts
  FOR ALL USING (public.is_superadmin())
  WITH CHECK (public.is_superadmin());

CREATE POLICY venue_ledger_entries_select ON public.venue_ledger_entries
  FOR SELECT USING (
    public.is_superadmin()
    OR public.is_venue_owner(venue_id)
    OR public.has_venue_permission(venue_id, 'sales.view')
    OR public.has_venue_permission(venue_id, 'reports.view')
  );

CREATE POLICY venue_ledger_entries_superadmin_write ON public.venue_ledger_entries
  FOR ALL USING (public.is_superadmin())
  WITH CHECK (public.is_superadmin());

-- AUDIT LOGS
CREATE POLICY audit_logs_select_scoped ON public.audit_logs
  FOR SELECT USING (
    public.is_superadmin()
    OR (venue_id IS NOT NULL AND public.has_venue_permission(venue_id, 'audits.view'))
  );

CREATE POLICY audit_logs_insert_superadmin_or_owner ON public.audit_logs
  FOR INSERT WITH CHECK (
    public.is_superadmin()
    OR (venue_id IS NOT NULL AND public.is_venue_owner(venue_id) AND actor_profile_id = auth.uid())
  );

-- -----------------------------------------------------------------------------
-- 4. Storage Buckets y Políticas Aisladas por venue_id
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('venue-assets', 'venue-assets', true),
  ('payout-receipts', 'payout-receipts', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY storage_venue_assets_public_read ON storage.objects
  FOR SELECT USING (bucket_id = 'venue-assets');

CREATE POLICY storage_venue_assets_tenant_write ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'venue-assets'
    AND (
      public.is_superadmin()
      OR (
        (storage.foldername(name))[1] = 'venues'
        AND (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        AND public.has_venue_permission(((storage.foldername(name))[2])::uuid, 'products.manage')
      )
    )
  );

CREATE POLICY storage_venue_assets_tenant_delete ON storage.objects
  FOR DELETE USING (
    bucket_id = 'venue-assets'
    AND (
      public.is_superadmin()
      OR (
        (storage.foldername(name))[1] = 'venues'
        AND (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        AND public.has_venue_permission(((storage.foldername(name))[2])::uuid, 'products.manage')
      )
    )
  );

CREATE POLICY storage_payout_receipts_read ON storage.objects
  FOR SELECT USING (
    bucket_id = 'payout-receipts'
    AND (
      public.is_superadmin()
      OR (
        (storage.foldername(name))[1] = 'venues'
        AND (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        AND public.is_venue_owner(((storage.foldername(name))[2])::uuid)
      )
    )
  );

CREATE POLICY storage_payout_receipts_superadmin_write ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'payout-receipts'
    AND public.is_superadmin()
  );
