import { NextResponse } from "next/server";
import { toPostGisPoint } from "@/lib/geo/format";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireVenueApiPermission } from "@/modules/auth/api-guards";
import {
  isValidCoordinates,
  sanitizeGalleryUrls,
  sanitizeHttpUrl,
  sanitizePromoVideoUrl,
  sanitizeVenueSocialLinks,
} from "@/modules/venues/contracts";
import type { VenueSocialLinks } from "@/types/domain";

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as {
      venueId?: string;
      name?: string;
      description?: string | null;
      address?: string | null;
      city?: string | null;
      logoUrl?: string | null;
      coverUrl?: string | null;
      galleryUrls?: string[] | null;
      promoVideoUrl?: string | null;
      socialLinks?: VenueSocialLinks | null;
      latitude?: number | null;
      longitude?: number | null;
    };

    const venueId = body.venueId ?? "";
    const guard = await requireVenueApiPermission(venueId, {
      requireOwner: true,
    });
    if (!guard.ok) return guard.response;

    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) {
      return NextResponse.json(
        { error: "El nombre del boliche es obligatorio." },
        { status: 400 },
      );
    }

    const updates: Record<string, unknown> = {
      name,
      description:
        typeof body.description === "string"
          ? body.description.trim() || null
          : null,
      address:
        typeof body.address === "string" ? body.address.trim() || null : null,
      city: typeof body.city === "string" ? body.city.trim() || null : null,
      logo_url: body.logoUrl ? sanitizeHttpUrl(body.logoUrl) : null,
      cover_url: body.coverUrl ? sanitizeHttpUrl(body.coverUrl) : null,
    };

    if (body.logoUrl && !updates.logo_url) {
      return NextResponse.json(
        { error: "La URL del logo no es válida." },
        { status: 400 },
      );
    }

    if (body.coverUrl && !updates.cover_url) {
      return NextResponse.json(
        { error: "La URL de la portada no es válida." },
        { status: 400 },
      );
    }

    if (body.galleryUrls !== undefined) {
      const galleryCheck = sanitizeGalleryUrls(body.galleryUrls);
      if (!galleryCheck.ok) {
        return NextResponse.json(
          { error: galleryCheck.error },
          { status: 400 },
        );
      }
      updates.gallery_urls = galleryCheck.urls;
    }

    if (body.promoVideoUrl !== undefined) {
      const videoCheck = sanitizePromoVideoUrl(body.promoVideoUrl);
      if (!videoCheck.ok) {
        return NextResponse.json(
          { error: videoCheck.error },
          { status: 400 },
        );
      }
      updates.promo_video_url = videoCheck.url;
    }

    if (body.socialLinks !== undefined) {
      const socialCheck = sanitizeVenueSocialLinks(body.socialLinks);
      if (!socialCheck.ok) {
        return NextResponse.json(
          { error: socialCheck.error },
          { status: 400 },
        );
      }
      updates.social_links = socialCheck.links;
    }

    const hasLat = body.latitude !== null && body.latitude !== undefined;
    const hasLng = body.longitude !== null && body.longitude !== undefined;

    if (hasLat !== hasLng) {
      return NextResponse.json(
        { error: "Debés informar latitud y longitud juntas." },
        { status: 400 },
      );
    }

    if (hasLat && hasLng) {
      const lat = Number(body.latitude);
      const lng = Number(body.longitude);
      if (!isValidCoordinates(lat, lng)) {
        return NextResponse.json(
          { error: "Las coordenadas geográficas están fuera de rango." },
          { status: 400 },
        );
      }
      updates.location = toPostGisPoint(lat, lng);
    }

    const admin = createSupabaseAdminClient();
    const { data: updated, error } = await admin
      .from("venues")
      .update(updates)
      .eq("id", venueId)
      .select("*")
      .single();

    if (error || !updated) {
      return NextResponse.json(
        { error: error?.message ?? "No se pudo actualizar el boliche." },
        { status: 500 },
      );
    }

    await admin.from("audit_logs").insert({
      venue_id: venueId,
      actor_profile_id: guard.actor.profile.id,
      action: "venue_profile_updated",
      entity_type: "venue",
      entity_id: venueId,
      metadata: {
        updated_fields: Object.keys(updates),
        superadmin_override: guard.isSuperadminOverride,
      },
    });

    return NextResponse.json({ venue: updated }, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Error inesperado actualizando el boliche.",
      },
      { status: 500 },
    );
  }
}
