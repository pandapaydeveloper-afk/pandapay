import { SignOutButton } from "@/components/auth/SignOutButton";
import { StaffQrScanner } from "@/components/staff/StaffQrScanner";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireStaffActor } from "@/modules/auth/server";
import { isVenueOpenAt } from "@/modules/venues/schedules";
import type { VenueSchedule } from "@/types/domain";

export default async function StaffDoorPage() {
  const { actor, membership, venue } = await requireStaffActor("door_staff");

  let scheduleSyncBlocked = false;
  if (venue.sync_staff_with_schedule) {
    const admin = createSupabaseAdminClient();
    const { data: schedules } = await admin
      .from("venue_schedules")
      .select("day_of_week, open_time, close_time, closes_next_day, is_active")
      .eq("venue_id", venue.id)
      .eq("is_active", true);

    const openNow = isVenueOpenAt(
      ((schedules ?? []) as Partial<VenueSchedule>[]).map((s) => ({
        dayOfWeek: s.day_of_week ?? 0,
        openTime: s.open_time ?? "00:00",
        closeTime: s.close_time ?? "23:59",
        closesNextDay: Boolean(s.closes_next_day),
        isActive: s.is_active !== false,
      })),
    );
    scheduleSyncBlocked = !openNow;
  }

  return (
    <div className="space-y-4">
      <GlassCard className="flex flex-wrap items-center justify-between gap-2 p-4">
        <div>
          <p className="text-xs text-zinc-400">
            Puerta • {venue.name} ({venue.venue_code})
          </p>
          <p className="text-sm font-bold text-white">
            {actor.profile.full_name ?? membership.username}{" "}
            <span className="font-mono text-xs text-zinc-400">
              @{membership.username}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          {venue.sync_staff_with_schedule && (
            <StatusBadge
              label={
                scheduleSyncBlocked
                  ? "Fuera de horario operativo"
                  : "Turno operativo activo"
              }
              tone={scheduleSyncBlocked ? "danger" : "success"}
            />
          )}
          <SignOutButton redirectTo="/staff/login" confirmStaffLogout />
        </div>
      </GlassCard>

      <StaffQrScanner mode="door" venueName={venue.name} />
    </div>
  );
}
