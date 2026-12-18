import {
  CatalogManager,
  type CategoryRow,
  type ProductRow,
} from "@/components/admin/CatalogManager";
import { hasVenuePermission } from "@/lib/permissions/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireVenueAdminContext } from "@/modules/auth/server";

export default async function AdminConsumicionesPage() {
  const { actor, venue } = await requireVenueAdminContext();

  const canManageProducts = hasVenuePermission(
    actor.security,
    venue.id,
    "products.manage",
  );
  const canEditPrices = hasVenuePermission(
    actor.security,
    venue.id,
    "prices.edit",
  );

  if (!canManageProducts && !canEditPrices) {
    return (
      <p className="text-sm text-zinc-300">
        No tenés permisos para ver ni editar consumiciones.
      </p>
    );
  }

  const admin = createSupabaseAdminClient();
  const [{ data: cats }, { data: prods }] = await Promise.all([
    admin
      .from("product_categories")
      .select("id, name, sort_order, is_active")
      .eq("venue_id", venue.id)
      .order("sort_order", { ascending: true }),
    admin
      .from("products")
      .select("id, category_id, name, description, image_url, price_cents, is_available")
      .eq("venue_id", venue.id)
      .order("sort_order", { ascending: true }),
  ]);

  return (
    <CatalogManager
      venueId={venue.id}
      canManageProducts={canManageProducts}
      canEditPrices={canEditPrices}
      categories={(cats ?? []) as CategoryRow[]}
      products={(prods ?? []) as ProductRow[]}
    />
  );
}
