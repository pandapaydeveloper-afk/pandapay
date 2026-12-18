import { ScheduleManager } from "@/components/admin/ScheduleManager";
import { hasVenuePermission } from "@/lib/permissions/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireVenueAdminContext } from "@/modules/auth/server";
import type { VenueSchedule } from "@/types/domain";

export default async function AdminHorariosPage() {
  const { actor, venue, membership, isSuperadminOverride } =
    await requireVenueAdminContext();

  const canManageSchedule =
    isSuperadminOverride ||
    membership.role === "owner" ||
    hasVenuePermission(actor.security, venue.id, "tickets.manage");

  if (!canManageSchedule) {
    return (
      <p className="text-sm text-zinc-300">
        No tenés permisos para configurar horarios de apertura y cierre.
      </p>
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: schedules } = await admin
    .from("venue_schedules")
    .select("*")
    .eq("venue_id", venue.id)
    .order("day_of_week", { ascending: true })
    .order("open_time", { ascending: true });

  return (
    <ScheduleManager
      venueId={venue.id}
      venueName={venue.name}
      initialSchedules={(schedules ?? []) as VenueSchedule[]}
      initialSyncSales={Boolean(venue.sync_sales_with_schedule)}
      initialSyncStaff={Boolean(venue.sync_staff_with_schedule)}
    />
  );
}
