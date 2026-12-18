import { CarouselManager } from "@/components/admin/CarouselManager";
import { hasVenuePermission } from "@/lib/permissions/guards";
import { requireVenueAdminContext } from "@/modules/auth/server";

export default async function AdminCarruselPage() {
  const { actor, venue, membership, isSuperadminOverride } =
    await requireVenueAdminContext();

  const canManageCarousel =
    isSuperadminOverride ||
    membership.role === "owner" ||
    hasVenuePermission(actor.security, venue.id, "products.manage") ||
    hasVenuePermission(actor.security, venue.id, "tickets.manage");

  if (!canManageCarousel) {
    return (
      <p className="text-sm text-zinc-300">
        No tenés permisos para administrar el carrusel de fotos.
      </p>
    );
  }

  return (
    <CarouselManager
      venueId={venue.id}
      venueName={venue.name}
      initialPhotos={Array.isArray(venue.gallery_urls) ? venue.gallery_urls : []}
      initialAutoplay={venue.carousel_autoplay ?? true}
      initialIntervalSeconds={venue.carousel_interval_seconds ?? 4}
    />
  );
}
