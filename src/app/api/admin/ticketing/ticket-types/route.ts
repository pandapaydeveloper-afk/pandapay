import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/modules/audit/service";
import { requireVenueApiPermission } from "@/modules/auth/api-guards";

export async function POST(request: NextRequest) {
  let body: {
    venueId?: string;
    eventId?: string;
    name?: string;
    tierCategory?: "general" | "vip";
    description?: string | null;
    totalCapacity?: number;
    entryValidFrom?: string;
    entryValidUntil?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const venueId = (body.venueId ?? "").trim();
  const eventId = (body.eventId ?? "").trim();
  const name = (body.name ?? "").trim();
  const totalCapacity = body.totalCapacity ?? 0;

  if (
    !venueId ||
    !eventId ||
    name.length < 2 ||
    !Number.isInteger(totalCapacity) ||
    totalCapacity <= 0 ||
    !body.entryValidFrom ||
    !body.entryValidUntil
  ) {
    return NextResponse.json(
      { error: "Datos inválidos para el tipo de entrada." },
      { status: 400 },
    );
  }

  if (Date.parse(body.entryValidUntil) <= Date.parse(body.entryValidFrom)) {
    return NextResponse.json(
      { error: "El horario de cierre de ingreso debe ser posterior al inicio." },
      { status: 400 },
    );
  }

  const guard = await requireVenueApiPermission(venueId, {
    requiredPermission: "tickets.manage",
  });
  if (!guard.ok) return guard.response;

  const admin = createSupabaseAdminClient();
  const tierCategory = body.tierCategory === "vip" ? "vip" : "general";

  const { data: ticketType, error } = await admin
    .from("ticket_types")
    .insert({
      venue_id: venueId,
      event_id: eventId,
      name,
      tier_category: tierCategory,
      description: body.description?.trim() || null,
      total_capacity: totalCapacity,
      entry_valid_from: new Date(body.entryValidFrom).toISOString(),
      entry_valid_until: new Date(body.entryValidUntil).toISOString(),
      is_active: true,
    })
    .select("*")
    .single();

  if (error || !ticketType) {
    return NextResponse.json(
      { error: error?.message ?? "No se pudo crear el tipo de entrada." },
      { status: 400 },
    );
  }

  await recordAuditLog({
    venueId,
    actorProfileId: guard.actor.profile.id,
    actorRole: guard.membership.role,
    action: "ticket_type_created",
    entityType: "ticket_types",
    entityId: ticketType.id,
    afterData: {
      event_id: eventId,
      name,
      tier_category: tierCategory,
      total_capacity: totalCapacity,
    },
  });

  return NextResponse.json({ ticketType }, { status: 201 });
}
