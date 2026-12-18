import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/modules/audit/service";
import { requireVenueApiPermission } from "@/modules/auth/api-guards";
import {
  buildEventTimestampsFromDate,
  generateUpcomingTemplateDates,
  type DefaultTierConfig,
} from "@/modules/ticketing/recurrence";
import type { EventReleaseMode } from "@/types/domain";

export async function POST(request: NextRequest) {
  let body: {
    venueId?: string;
    name?: string;
    dayOfWeek?: number;
    releaseMode?: EventReleaseMode;
    advanceDays?: number;
    doorsOpenTime?: string;
    doorsCloseTime?: string;
    defaultTiersConfig?: DefaultTierConfig[];
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const venueId = (body.venueId ?? "").trim();
  const name = (body.name ?? "").trim();
  const dayOfWeek = body.dayOfWeek;
  const releaseMode: EventReleaseMode = body.releaseMode ?? "weekly";
  const advanceDays = body.advanceDays ?? (releaseMode === "weekly" ? 7 : 30);

  if (
    !venueId ||
    name.length < 2 ||
    !Number.isInteger(dayOfWeek) ||
    (dayOfWeek ?? -1) < 0 ||
    (dayOfWeek ?? 9) > 6
  ) {
    return NextResponse.json(
      { error: "Datos inválidos para la plantilla recurrente." },
      { status: 400 },
    );
  }

  const guard = await requireVenueApiPermission(venueId, {
    requiredPermission: "tickets.manage",
  });
  if (!guard.ok) return guard.response;

  const admin = createSupabaseAdminClient();
  const { data: template, error } = await admin
    .from("event_templates")
    .insert({
      venue_id: venueId,
      name,
      day_of_week: dayOfWeek,
      release_mode: releaseMode,
      advance_days: Math.min(Math.max(advanceDays, 1), 180),
      default_doors_open_time: body.doorsOpenTime ?? "23:30",
      default_doors_close_time: body.doorsCloseTime ?? "05:30",
      default_tiers_config: body.defaultTiersConfig ?? [],
      is_active: true,
    })
    .select("*")
    .single();

  if (error || !template) {
    return NextResponse.json(
      { error: error?.message ?? "No se pudo crear la plantilla." },
      { status: 400 },
    );
  }

  await recordAuditLog({
    venueId,
    actorProfileId: guard.actor.profile.id,
    actorRole: guard.membership.role,
    action: "event_template_created",
    entityType: "event_templates",
    entityId: template.id,
    afterData: { name, day_of_week: dayOfWeek, release_mode: releaseMode },
  });

  return NextResponse.json({ template }, { status: 201 });
}

/**
 * Materializa fechas concretas futuras para una plantilla recurrente sin duplicarlas.
 */
export async function PUT(request: NextRequest) {
  let body: { venueId?: string; templateId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const venueId = (body.venueId ?? "").trim();
  const templateId = (body.templateId ?? "").trim();
  if (!venueId || !templateId) {
    return NextResponse.json(
      { error: "Faltan venueId o templateId." },
      { status: 400 },
    );
  }

  const guard = await requireVenueApiPermission(venueId, {
    requiredPermission: "tickets.manage",
  });
  if (!guard.ok) return guard.response;

  const admin = createSupabaseAdminClient();
  const { data: template } = await admin
    .from("event_templates")
    .select("*")
    .eq("id", templateId)
    .eq("venue_id", venueId)
    .maybeSingle();

  if (!template) {
    return NextResponse.json(
      { error: "Plantilla recurrente no encontrada." },
      { status: 404 },
    );
  }

  const targetDates = generateUpcomingTemplateDates(
    template.day_of_week as number,
    template.release_mode as EventReleaseMode,
    template.advance_days as number,
  );

  const { data: existingEvents } = await admin
    .from("events")
    .select("event_date")
    .eq("template_id", templateId)
    .in("event_date", targetDates);

  const existingSet = new Set(
    (existingEvents ?? []).map((e) => e.event_date as string),
  );
  const pendingDates = targetDates.filter((d) => !existingSet.has(d));

  const createdEvents = [];
  const tiers = (template.default_tiers_config ?? []) as DefaultTierConfig[];

  for (const eventDate of pendingDates) {
    const { doorsOpenAt, doorsCloseAt } = buildEventTimestampsFromDate(
      eventDate,
      template.default_doors_open_time as string,
      template.default_doors_close_time as string,
    );

    const { data: ev, error: evErr } = await admin
      .from("events")
      .insert({
        venue_id: venueId,
        template_id: templateId,
        title: template.name,
        event_date: eventDate,
        doors_open_at: doorsOpenAt,
        doors_close_at: doorsCloseAt,
        status: "published",
      })
      .select("*")
      .single();

    if (evErr || !ev) continue;
    createdEvents.push(ev);

    // Crear tipos de entrada y primera tanda si la plantilla tiene configuración por defecto
    for (const tier of tiers) {
      const entryEndMs =
        Date.parse(doorsOpenAt) + (tier.entryOffsetEndHours ?? 3) * 3600 * 1000;
      const entryValidUntil = new Date(
        Math.min(entryEndMs, Date.parse(doorsCloseAt)),
      ).toISOString();

      const { data: tt } = await admin
        .from("ticket_types")
        .insert({
          venue_id: venueId,
          event_id: ev.id,
          name: tier.ticketTypeName,
          total_capacity: tier.totalCapacity,
          entry_valid_from: doorsOpenAt,
          entry_valid_until: entryValidUntil,
          is_active: true,
        })
        .select("id")
        .single();

      if (tt) {
        await admin.from("presale_batches").insert({
          venue_id: venueId,
          ticket_type_id: tt.id,
          name: tier.batchName,
          batch_order: 1,
          price_cents: tier.priceCents,
          stock_total: tier.batchStock,
          starts_at: new Date().toISOString(),
          ends_at: doorsCloseAt,
          is_active: true,
        });
      }
    }
  }

  await recordAuditLog({
    venueId,
    actorProfileId: guard.actor.profile.id,
    actorRole: guard.membership.role,
    action: "event_template_materialized",
    entityType: "event_templates",
    entityId: templateId,
    afterData: {
      created_count: createdEvents.length,
      dates: createdEvents.map((e) => e.event_date),
    },
  });

  return NextResponse.json({ createdEvents });
}
