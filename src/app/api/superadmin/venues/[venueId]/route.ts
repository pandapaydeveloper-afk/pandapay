import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/modules/audit/service";
import { requireSuperadminApi } from "@/modules/auth/api-guards";
import type { VenueStatus } from "@/types/domain";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ venueId: string }> },
) {
  const guard = await requireSuperadminApi();
  if (!guard.ok) return guard.response;

  const { venueId } = await context.params;
  let body: {
    status?: VenueStatus;
    name?: string;
    city?: string;
    address?: string;
    description?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data: before } = await admin
    .from("venues")
    .select("*")
    .eq("id", venueId)
    .maybeSingle();

  if (!before) {
    return NextResponse.json({ error: "Boliche no encontrado." }, { status: 404 });
  }

  const updates: Record<string, unknown> = {};
  if (body.status === "active" || body.status === "suspended") {
    updates.status = body.status;
  }
  if (body.name && body.name.trim().length >= 2) {
    updates.name = body.name.trim();
  }
  if (body.city !== undefined) {
    updates.city = body.city.trim() || null;
  }
  if (body.address !== undefined) {
    updates.address = body.address.trim() || null;
  }
  if (body.description !== undefined) {
    updates.description = body.description.trim() || null;
  }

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
    actorRole: "superadmin",
    action: "venue_updated",
    entityType: "venues",
    entityId: venueId,
    beforeData: { status: before.status, name: before.name },
    afterData: { status: updated.status, name: updated.name },
  });

  return NextResponse.json({ venue: updated });
}
