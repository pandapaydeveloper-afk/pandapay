import {
  ProductPresalesManager,
  type PresaleProductOption,
} from "@/components/admin/ProductPresalesManager";
import { hasVenuePermission } from "@/lib/permissions/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireVenueAdminContext } from "@/modules/auth/server";
import type { ProductPresale } from "@/types/domain";

export default async function AdminConsumicionesPreventaPage() {
  const { actor, venue, membership, isSuperadminOverride } =
    await requireVenueAdminContext();

  const canManagePresales =
    isSuperadminOverride ||
    membership.role === "owner" ||
    hasVenuePermission(actor.security, venue.id, "presales.manage") ||
    hasVenuePermission(actor.security, venue.id, "products.manage") ||
    hasVenuePermission(actor.security, venue.id, "prices.edit");

  if (!canManagePresales) {
    return (
      <p className="text-sm text-zinc-300">
        No tenés permisos para configurar preventas de consumiciones.
      </p>
    );
  }

  const admin = createSupabaseAdminClient();
  const [{ data: products }, { data: presales }] = await Promise.all([
    admin
      .from("products")
      .select("id, name, price_cents, is_available")
      .eq("venue_id", venue.id)
      .order("name", { ascending: true }),
    admin
      .from("product_presales")
      .select("*")
      .eq("venue_id", venue.id)
      .order("created_at", { ascending: false }),
  ]);

  return (
    <ProductPresalesManager
      venueId={venue.id}
      venueName={venue.name}
      products={(products ?? []) as PresaleProductOption[]}
      presales={(presales ?? []) as ProductPresale[]}
    />
  );
}
