import { SignOutButton } from "@/components/auth/SignOutButton";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { requireStaffActor } from "@/modules/auth/server";

export default async function StaffBarPage() {
  const { actor, membership, venue } = await requireStaffActor("bar_staff");

  return (
    <div className="space-y-5">
      <GlassCard accent="orange" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs text-zinc-400">Boliche • {venue.venue_code}</p>
            <h1 className="text-xl font-bold text-white">
              Barra — {venue.name}
            </h1>
          </div>
          <StatusBadge label="Solo Consumiciones" tone="orange" />
        </div>

        <p className="text-xs text-zinc-300">
          Operador activo:{" "}
          <strong className="text-white">
            {actor.profile.full_name ?? membership.username}
          </strong>{" "}
          (<span className="font-mono text-zinc-400">@{membership.username}</span>)
        </p>

        <div className="rounded-xl border border-dashed border-[#FF6B2B]/40 bg-[#FF6B2B]/10 p-5 text-center">
          <p className="text-sm font-semibold text-white">
            Escáner operativo de consumiciones (Etapa 4)
          </p>
          <p className="mt-1 text-xs text-zinc-300">
            Tu sesión está restringida en servidor exclusivamente a pases{" "}
            <span className="font-mono text-[#FF8A3D]">
              pass_type = consumption
            </span>
            . No podés validar entradas ni acceder al panel administrativo.
          </p>
        </div>

        <div className="flex justify-end">
          <SignOutButton redirectTo="/staff/login" />
        </div>
      </GlassCard>
    </div>
  );
}
