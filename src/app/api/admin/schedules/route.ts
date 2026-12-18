import { NextResponse, type NextRequest } from "next/server";
import { hasVenuePermission } from "@/lib/permissions/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/modules/audit/service";
import { requireVenueApiPermission } from "@/modules/auth/api-guards";
import {
  WEEKDAY_LABELS_ES,
  doSchedulesOverlap,
  inferClosesNextDay,
  parseTimeToMinutes,
} from "@/modules/venues/schedules";
import type { VenueSchedule } from "@/types/domain";

function hasSchedulePermission(
  guard: Extract<Awaited<ReturnType<typeof requireVenueApiPermission>>, { ok: true }>,
  venueId: string,
): boolean {
  return (
    guard.isSuperadminOverride ||
    guard.membership.role === "owner" ||
    hasVenuePermission(guard.actor.security, venueId, "tickets.manage")
  );
}

export async function GET(request: NextRequest) {
  const venueId = request.nextUrl.searchParams.get("venueId")?.trim() ?? "";
  const guard = await requireVenueApiPermission(venueId);
  if (!guard.ok) return guard.response;
  if (!hasSchedulePermission(guard, venueId)) {
    return NextResponse.json({ error: "Sin permisos." }, { status: 403 });
  }

  const admin = createSupabaseAdminClient();
  const [{ data: schedules, error }, { data: venue }] = await Promise.all([
    admin
      .from("venue_schedules")
      .select("*")
      .eq("venue_id", venueId)
      .order("day_of_week", { ascending: true })
      .order("open_time", { ascending: true }),
    admin
      .from("venues")
      .select("sync_sales_with_schedule, sync_staff_with_schedule")
      .eq("id", venueId)
      .maybeSingle(),
  ]);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    schedules: schedules ?? [],
    syncSalesWithSchedule: Boolean(venue?.sync_sales_with_schedule),
    syncStaffWithSchedule: Boolean(venue?.sync_staff_with_schedule),
  });
}

export async function POST(request: NextRequest) {
  let body: {
    venueId?: string;
    dayOfWeek?: number;
    openTime?: string;
    closeTime?: string;
    closesNextDay?: boolean;
    label?: string | null;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const venueId = (body.venueId ?? "").trim();
  const dayOfWeek = Number(body.dayOfWeek);
  const openTime = (body.openTime ?? "").trim();
  const closeTime = (body.closeTime ?? "").trim();

  if (
    !venueId ||
    !Number.isInteger(dayOfWeek) ||
    dayOfWeek < 0 ||
    dayOfWeek > 6 ||
    parseTimeToMinutes(openTime) === null ||
    parseTimeToMinutes(closeTime) === null
  ) {
    return NextResponse.json(
      { error: "Día de la semana u horario de apertura/cierre inválidos." },
      { status: 400 },
    );
  }

  const guard = await requireVenueApiPermission(venueId);
  if (!guard.ok) return guard.response;
  if (!hasSchedulePermission(guard, venueId)) {
    return NextResponse.json({ error: "Sin permisos." }, { status: 403 });
  }

  const closesNextDay = inferClosesNextDay(
    openTime,
    closeTime,
    body.closesNextDay,
  );

  const admin = createSupabaseAdminClient();
  const { data: existing } = await admin
    .from("venue_schedules")
    .select("*")
    .eq("venue_id", venueId)
    .eq("is_active", true);

  const candidate = {
    dayOfWeek,
    openTime,
    closeTime,
    closesNextDay,
    isActive: true,
  };

  for (const row of (existing ?? []) as VenueSchedule[]) {
    if (
      doSchedulesOverlap(candidate, {
        dayOfWeek: row.day_of_week,
        openTime: row.open_time,
        closeTime: row.close_time,
        closesNextDay: row.closes_next_day,
        isActive: row.is_active,
      })
    ) {
      return NextResponse.json(
        {
          error: `El horario se solapa con la franja existente de ${WEEKDAY_LABELS_ES[row.day_of_week]} (${row.open_time.slice(0, 5)} - ${row.close_time.slice(0, 5)}).`,
        },
        { status: 409 },
      );
    }
  }

  const { data: schedule, error } = await admin
    .from("venue_schedules")
    .insert({
      venue_id: venueId,
      day_of_week: dayOfWeek,
      open_time: openTime,
      close_time: closeTime,
      closes_next_day: closesNextDay,
      label: body.label?.trim() || null,
      is_active: true,
    })
    .select("*")
    .single();

  if (error || !schedule) {
    return NextResponse.json(
      { error: error?.message ?? "No se pudo guardar el horario." },
      { status: 400 },
    );
  }

  await recordAuditLog({
    venueId,
    actorProfileId: guard.actor.profile.id,
    actorRole: guard.membership.role,
    action: "venue_schedule_created",
    entityType: "venue_schedules",
    entityId: schedule.id,
    afterData: {
      day_of_week: dayOfWeek,
      open_time: openTime,
      close_time: closeTime,
      closes_next_day: closesNextDay,
    },
  });

  return NextResponse.json({ schedule }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  let body: {
    venueId?: string;
    scheduleId?: string;
    isActive?: boolean;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const venueId = (body.venueId ?? "").trim();
  const scheduleId = (body.scheduleId ?? "").trim();
  if (!venueId || !scheduleId || typeof body.isActive !== "boolean") {
    return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  }

  const guard = await requireVenueApiPermission(venueId);
  if (!guard.ok) return guard.response;
  if (!hasSchedulePermission(guard, venueId)) {
    return NextResponse.json({ error: "Sin permisos." }, { status: 403 });
  }

  const admin = createSupabaseAdminClient();
  if (body.isActive) {
    const { data: target } = await admin
      .from("venue_schedules")
      .select("*")
      .eq("id", scheduleId)
      .eq("venue_id", venueId)
      .maybeSingle<VenueSchedule>();

    if (!target) {
      return NextResponse.json(
        { error: "Horario no encontrado." },
        { status: 404 },
      );
    }

    const { data: others } = await admin
      .from("venue_schedules")
      .select("*")
      .eq("venue_id", venueId)
      .eq("is_active", true)
      .neq("id", scheduleId);

    for (const row of (others ?? []) as VenueSchedule[]) {
      if (
        doSchedulesOverlap(
          {
            dayOfWeek: target.day_of_week,
            openTime: target.open_time,
            closeTime: target.close_time,
            closesNextDay: target.closes_next_day,
            isActive: true,
          },
          {
            dayOfWeek: row.day_of_week,
            openTime: row.open_time,
            closeTime: row.close_time,
            closesNextDay: row.closes_next_day,
            isActive: true,
          },
        )
      ) {
        return NextResponse.json(
          {
            error: `No se puede reactivar porque se solapa con ${WEEKDAY_LABELS_ES[row.day_of_week]} (${row.open_time.slice(0, 5)} - ${row.close_time.slice(0, 5)}).`,
          },
          { status: 409 },
        );
      }
    }
  }

  const { data: updated, error } = await admin
    .from("venue_schedules")
    .update({ is_active: body.isActive })
    .eq("id", scheduleId)
    .eq("venue_id", venueId)
    .select("*")
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message ?? "No se pudo actualizar el horario." },
      { status: 400 },
    );
  }

  return NextResponse.json({ schedule: updated });
}

/**
 * Actualiza los switches de sincronización operativa con ventas y puerta/barra.
 */
export async function PUT(request: NextRequest) {
  let body: {
    venueId?: string;
    syncSalesWithSchedule?: boolean;
    syncStaffWithSchedule?: boolean;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const venueId = (body.venueId ?? "").trim();
  const guard = await requireVenueApiPermission(venueId);
  if (!guard.ok) return guard.response;
  if (!hasSchedulePermission(guard, venueId)) {
    return NextResponse.json({ error: "Sin permisos." }, { status: 403 });
  }

  const syncSales = Boolean(body.syncSalesWithSchedule);
  const syncStaff = Boolean(body.syncStaffWithSchedule);

  const admin = createSupabaseAdminClient();
  const { data: updated, error } = await admin
    .from("venues")
    .update({
      sync_sales_with_schedule: syncSales,
      sync_staff_with_schedule: syncStaff,
    })
    .eq("id", venueId)
    .select("id, sync_sales_with_schedule, sync_staff_with_schedule")
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message ?? "No se pudo guardar la sincronización." },
      { status: 400 },
    );
  }

  await recordAuditLog({
    venueId,
    actorProfileId: guard.actor.profile.id,
    actorRole: guard.membership.role,
    action: "venue_schedule_sync_updated",
    entityType: "venues",
    entityId: venueId,
    afterData: {
      sync_sales_with_schedule: syncSales,
      sync_staff_with_schedule: syncStaff,
    },
  });

  return NextResponse.json({ sync: updated });
}

export async function DELETE(request: NextRequest) {
  const venueId = request.nextUrl.searchParams.get("venueId")?.trim() ?? "";
  const scheduleId = request.nextUrl.searchParams.get("scheduleId")?.trim() ?? "";
  if (!venueId || !scheduleId) {
    return NextResponse.json({ error: "Parámetros inválidos." }, { status: 400 });
  }

  const guard = await requireVenueApiPermission(venueId);
  if (!guard.ok) return guard.response;
  if (!hasSchedulePermission(guard, venueId)) {
    return NextResponse.json({ error: "Sin permisos." }, { status: 403 });
  }

  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("venue_schedules")
    .delete()
    .eq("id", scheduleId)
    .eq("venue_id", venueId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await recordAuditLog({
    venueId,
    actorProfileId: guard.actor.profile.id,
    actorRole: guard.membership.role,
    action: "venue_schedule_deleted",
    entityType: "venue_schedules",
    entityId: scheduleId,
  });

  return NextResponse.json({ ok: true });
}
