import { NextResponse, type NextRequest } from "next/server";
import { toPostGisPoint } from "@/lib/geo/format";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/modules/audit/service";
import { requireVenueApiPermission } from "@/modules/auth/api-guards";

export async function PATCH(request: NextRequest) {
  let body: {
    venueId?: string;
    name?: string;
    description?: string | null;
    address?: string | null;
    city?: string | null;
    logoUrl?: string | null;
    coverUrl?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const venueId = (body.venueId ?? "").trim();
  if (!venueId) {
    return NextResponse.json({ error: "Falta venueId." }, { status: 400 });
  }

  const guard = await requireVenueApiPermission(venueId, { requireOwner: true });
  if (!guard.ok) return guard.response;

  const updates: Record<string, unknown> = {};
  if (body.name !== undefined) {
    if (body.name.trim().length < 2) {
      return NextResponse.json(
        { error: "El nombre del boliche debe tener al menos 2 caracteres." },
        { status: 400 },
      );
    }
    updates.name = body.name.trim();
  }
  if (body.description !== undefined) {
    updates.description = body.description?.trim() || null;
  }
  if (body.address !== undefined) {
    updates.address = body.address?.trim() || null;
  }
  if (body.city !== undefined) {
    updates.city = body.city?.trim() || null;
  }
  if (body.logoUrl !== undefined) {
    updates.logo_url = body.logoUrl?.trim() || null;
  }
  if (body.coverUrl !== undefined) {
    updates.cover_url = body.coverUrl?.trim() || null;
  }
  if (
    body.latitude !== undefined &&
    body.longitude !== undefined &&
    body.latitude !== null &&
    body.longitude !== null
  ) {
    try {
      updates.location = toPostGisPoint(body.latitude, body.longitude);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Coordenadas inválidas." },
        { status: 400 },
      );
    }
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
      { status: 400 },
    );
  }

  await recordAuditLog({
    venueId,
    actorProfileId: guard.actor.profile.id,
    actorRole: "owner",
    action: "venue_profile_updated",
    entityType: "venues",
    entityId: venueId,
    afterData: updates,
  });

  return NextResponse.json({ venue: updated });
}
