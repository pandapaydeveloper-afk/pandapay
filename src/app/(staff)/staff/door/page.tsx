import { SignOutButton } from "@/components/auth/SignOutButton";
import { StaffQrScanner } from "@/components/staff/StaffQrScanner";
import { GlassCard } from "@/components/ui/GlassCard";
import { requireStaffActor } from "@/modules/auth/server";

export default async function StaffDoorPage() {
  const { actor, membership, venue } = await requireStaffActor("door_staff");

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
        <SignOutButton redirectTo="/staff/login" />
      </GlassCard>

      <StaffQrScanner mode="door" venueName={venue.name} />
    </div>
  );
}
