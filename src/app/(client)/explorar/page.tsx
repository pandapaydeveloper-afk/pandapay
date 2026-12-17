import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  LoadingState,
  PaymentStatusCard,
} from "@/components/ui/SystemStates";

export default function ClientExploreShellPage() {
  return (
    <div className="space-y-5">
      <GlassCard accent="violet" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <StatusBadge label="Entorno Clientes • Estructura Base" tone="violet" />
          <span className="text-xs text-zinc-400">PostGIS listo</span>
        </div>
        <h1 className="text-xl font-bold text-white">
          Descubrimiento por cercanía
        </h1>
        <p className="text-sm text-zinc-300">
          En las siguientes etapas esta pantalla conectará con boliches activos
          ordenados por distancia geográfica y presentará sus secciones
          separadas:
        </p>
        <div className="grid grid-cols-2 gap-2 pt-1">
          <div className="rounded-xl border border-[#7C3AED]/40 bg-[#7C3AED]/15 p-3 text-center">
            <p className="text-sm font-semibold text-white">Entradas</p>
            <p className="text-xs text-zinc-300">1 QR por entrada</p>
          </div>
          <div className="rounded-xl border border-[#FF6B2B]/40 bg-[#FF6B2B]/15 p-3 text-center">
            <p className="text-sm font-semibold text-white">Consumiciones</p>
            <p className="text-xs text-zinc-300">1 QR por unidad</p>
          </div>
        </div>
      </GlassCard>

      <LoadingState
        title="Catálogo real pendiente de Etapa 3"
        subtitle="Las consultas a eventos y menús se conectarán sobre PostgreSQL + RLS."
      />

      <PaymentStatusCard
        status="pending"
        message="Ejemplo visual del componente estandarizado de pago pendiente para futuras etapas."
      />
    </div>
  );
}
