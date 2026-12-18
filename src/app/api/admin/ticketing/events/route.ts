import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/modules/audit/service";
import { requireVenueApiPermission } from "@/modules/auth/api-guards";
import { buildEventTimestampsFromDate } from "@/modules/ticketing/recurrence";
import type { EventStatus } from "@/types/domain";

export async function POST(request: NextRequest) {
  let body: {
    venueId?: string;
    title?: string;
    description?: string | null;
    eventDate?: string;
    doorsOpenTime?: string;
    doorsCloseTime?: string;
    status?: EventStatus;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const venueId = (body.venueId ?? "").trim();
  const title = (body.title ?? "").trim();
  const eventDate = (body.eventDate ?? "").trim();

  if (!venueId || title.length < 2 || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
    return NextResponse.json(
      { error: "Título o fecha del evento inválidos." },
      { status: 400 },
    );
  }

  const guard = await requireVenueApiPermission(venueId, {
    requiredPermission: "tickets.manage",
  });
  if (!guard.ok) return guard.response;

  let timestamps: { doorsOpenAt: string; doorsCloseAt: string };
  try {
    timestamps = buildEventTimestampsFromDate(
      eventDate,
      body.doorsOpenTime ?? "23:30",
      body.doorsCloseTime ?? "05:30",
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Horario inválido." },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: event, error } = await admin
    .from("events")
    .insert({
      venue_id: venueId,
      title,
      description: body.description?.trim() || null,
      event_date: eventDate,
      doors_open_at: timestamps.doorsOpenAt,
      doors_close_at: timestamps.doorsCloseAt,
      status: body.status ?? "published",
    })
    .select("*")
    .single();

  if (error || !event) {
    return NextResponse.json(
      { error: error?.message ?? "No se pudo crear el evento." },
      { status: 400 },
    );
  }

  await recordAuditLog({
    venueId,
    actorProfileId: guard.actor.profile.id,
    actorRole: guard.membership.role,
    action: "event_created",
    entityType: "events",
    entityId: event.id,
    afterData: { title, event_date: eventDate, status: event.status },
  });

  return NextResponse.json({ event }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  let body: {
    venueId?: string;
    eventId?: string;
    status?: EventStatus;
    title?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const venueId = (body.venueId ?? "").trim();
  const eventId = (body.eventId ?? "").trim();
  if (!venueId || !eventId) {
    return NextResponse.json(
      { error: "Faltan venueId o eventId." },
      { status: 400 },
    );
  }

  const guard = await requireVenueApiPermission(venueId, {
    requiredPermission: "tickets.manage",
  });
  if (!guard.ok) return guard.response;

  const updates: Record<string, unknown> = {};
  if (body.status) updates.status = body.status;
  if (body.title && body.title.trim().length >= 2) {
    updates.title = body.title.trim();
  }

  const admin = createSupabaseAdminClient();
  const { data: event, error } = await admin
    .from("events")
    .update(updates)
    .eq("id", eventId)
    .eq("venue_id", venueId)
    .select("*")
    .single();

  if (error || !event) {
    return NextResponse.json(
      { error: error?.message ?? "Evento no encontrado." },
      { status: 400 },
    );
  }

  await recordAuditLog({
    venueId,
    actorProfileId: guard.actor.profile.id,
    actorRole: guard.membership.role,
    action: "event_updated",
    entityType: "events",
    entityId: eventId,
    afterData: updates,
  });

  return NextResponse.json({ event });
}
