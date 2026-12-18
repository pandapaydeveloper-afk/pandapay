import { SignOutButton } from "@/components/auth/SignOutButton";
import { StaffQrScanner } from "@/components/staff/StaffQrScanner";
import { GlassCard } from "@/components/ui/GlassCard";
import { requireStaffActor } from "@/modules/auth/server";

export default async function StaffBarPage() {
  const { actor, membership, venue } = await requireStaffActor("bar_staff");

  return (
    <div className="space-y-4">
      <GlassCard className="flex flex-wrap items-center justify-between gap-2 p-4">
        <div>
          <p className="text-xs text-zinc-400">
            Barra • {venue.name} ({venue.venue_code})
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

      <StaffQrScanner mode="bar" venueName={venue.name} />
    </div>
  );
}
