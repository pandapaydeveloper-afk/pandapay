import { SignOutButton } from "@/components/auth/SignOutButton";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { requireStaffActor } from "@/modules/auth/server";

export default async function StaffDoorPage() {
  const { actor, membership, venue } = await requireStaffActor("door_staff");

  return (
    <div className="space-y-5">
      <GlassCard accent="violet" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs text-zinc-400">Boliche • {venue.venue_code}</p>
            <h1 className="text-xl font-bold text-white">
              Puerta — {venue.name}
            </h1>
          </div>
          <StatusBadge label="Solo Entradas" tone="violet" />
        </div>

        <p className="text-xs text-zinc-300">
          Operador activo:{" "}
          <strong className="text-white">
            {actor.profile.full_name ?? membership.username}
          </strong>{" "}
          (<span className="font-mono text-zinc-400">@{membership.username}</span>)
        </p>

        <div className="rounded-xl border border-dashed border-[#A855F7]/40 bg-[#7C3AED]/10 p-5 text-center">
          <p className="text-sm font-semibold text-white">
            Escáner operativo de entradas (Etapa 4)
          </p>
          <p className="mt-1 text-xs text-zinc-300">
            Tu sesión está restringida en servidor exclusivamente a pases{" "}
            <span className="font-mono text-[#C4B5FD]">pass_type = ticket</span>.
            No podés acceder a barra ni al panel administrativo.
          </p>
        </div>

        <div className="flex justify-end">
          <SignOutButton redirectTo="/staff/login" />
        </div>
      </GlassCard>
    </div>
  );
}
