import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";

const SUPERADMIN_MODULES = [
  {
    title: "Boliches y Códigos",
    detail: "Alta, edición, logos, suspensión y código único venue_code.",
  },
  {
    title: "Habilitación y Comisiones",
    detail:
      "Control exclusivo de Split Payments 1:N, Cobro Centralizado y % por boliche.",
  },
  {
    title: "Aprobación de Modalidades",
    detail:
      "Bandeja para aprobar o rechazar solicitudes de cambio con registro en audit_logs.",
  },
  {
    title: "Liquidaciones 24 h",
    detail:
      "Registro manual de transferencias, referencias y comprobantes en Cobro Centralizado.",
  },
];

export default function SuperadminShellPage() {
  return (
    <div className="space-y-6">
      <GlassCard accent="orange" className="space-y-2">
        <StatusBadge label="Estructura Privada Lista" tone="orange" />
        <h1 className="text-2xl font-bold text-white">
          Consola Global de PandaPay
        </h1>
        <p className="text-sm text-zinc-300">
          La autenticación con MFA obligatorio y las operaciones administrativas
          se habilitarán en las etapas siguientes. La base de datos ya garantiza
          un único Superadmin sin acceso desde registro público.
        </p>
      </GlassCard>

      <div className="grid gap-4 sm:grid-cols-2">
        {SUPERADMIN_MODULES.map((mod) => (
          <GlassCard key={mod.title} className="space-y-1.5">
            <h2 className="text-base font-bold text-white">{mod.title}</h2>
            <p className="text-sm text-zinc-300">{mod.detail}</p>
          </GlassCard>
        ))}
      </div>
    </div>
  );
}
