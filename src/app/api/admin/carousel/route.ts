import { NextResponse, type NextRequest } from "next/server";
import { hasVenuePermission } from "@/lib/permissions/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/modules/audit/service";
import { requireVenueApiPermission } from "@/modules/auth/api-guards";
import { sanitizeGalleryUrls } from "@/modules/venues/contracts";

export async function PATCH(request: NextRequest) {
  let body: {
    venueId?: string;
    galleryUrls?: string[];
    carouselAutoplay?: boolean;
    carouselIntervalSeconds?: number;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const venueId = (body.venueId ?? "").trim();
  const guard = await requireVenueApiPermission(venueId);
  if (!guard.ok) return guard.response;

  const allowed =
    guard.isSuperadminOverride ||
    guard.membership.role === "owner" ||
    hasVenuePermission(guard.actor.security, venueId, "products.manage") ||
    hasVenuePermission(guard.actor.security, venueId, "tickets.manage");

  if (!allowed) {
    return NextResponse.json(
      { error: "Sin permisos para administrar el carrusel del boliche." },
      { status: 403 },
    );
  }

  const galleryCheck = sanitizeGalleryUrls(body.galleryUrls ?? []);
  if (!galleryCheck.ok) {
    return NextResponse.json({ error: galleryCheck.error }, { status: 400 });
  }

  const interval = Number(body.carouselIntervalSeconds ?? 4);
  if (!Number.isInteger(interval) || interval < 1 || interval > 30) {
    return NextResponse.json(
      { error: "La velocidad del autoplay debe estar entre 1 y 30 segundos." },
      { status: 400 },
    );
  }

  const autoplay = Boolean(body.carouselAutoplay ?? true);
  const admin = createSupabaseAdminClient();

  const { data: updated, error } = await admin
    .from("venues")
    .update({
      gallery_urls: galleryCheck.urls,
      carousel_autoplay: autoplay,
      carousel_interval_seconds: interval,
    })
    .eq("id", venueId)
    .select("id, gallery_urls, carousel_autoplay, carousel_interval_seconds")
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message ?? "No se pudo guardar el carrusel." },
      { status: 500 },
    );
  }

  await recordAuditLog({
    venueId,
    actorProfileId: guard.actor.profile.id,
    actorRole: guard.membership.role,
    action: "venue_carousel_updated",
    entityType: "venues",
    entityId: venueId,
    afterData: {
      photo_count: galleryCheck.urls.length,
      carousel_autoplay: autoplay,
      carousel_interval_seconds: interval,
    },
  });

  return NextResponse.json({ carousel: updated }, { status: 200 });
}
