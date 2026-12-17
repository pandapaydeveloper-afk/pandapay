import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";

/**
 * Estado de carga esmerilado para pantallas nocturnas.
 */
export function LoadingState({
  title = "Cargando información...",
  subtitle = "Sincronizando de forma segura.",
}: {
  title?: string;
  subtitle?: string;
}) {
  return (
    <GlassCard className="animate-pulse space-y-3" aria-busy="true">
      <div className="flex items-center gap-3">
        <div className="h-4 w-4 rounded-full bg-gradient-to-tr from-[#FF6B2B] to-[#A855F7]" />
        <p className="text-sm font-semibold text-white">{title}</p>
      </div>
      <p className="text-xs text-zinc-400">{subtitle}</p>
      <div className="h-2.5 w-3/4 rounded-full bg-white/10" />
    </GlassCard>
  );
}

/**
 * Estado de error legible sin exponer detalles internos del servidor.
 */
export function ErrorState({
  title = "Ocurrió un inconveniente",
  description = "No pudimos completar la operación. Intentá nuevamente en unos segundos.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <GlassCard accent="danger" role="alert" className="space-y-2">
      <StatusBadge label="Error operativo" tone="danger" />
      <h3 className="text-base font-semibold text-white">{title}</h3>
      <p className="text-sm text-zinc-300">{description}</p>
    </GlassCard>
  );
}

/**
 * Indicador de estado de conexión (importante en boliches con baja señal).
 */
export function ConnectionBanner({
  status,
}: {
  status: "online" | "offline" | "reconnecting";
}) {
  if (status === "online") {
    return (
      <div className="glass-pill inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs text-emerald-300">
        <span className="h-2 w-2 rounded-full bg-emerald-400" />
        Conectado en tiempo real
      </div>
    );
  }

  if (status === "reconnecting") {
    return (
      <div className="glass-pill inline-flex items-center gap-2 rounded-full border-amber-400/40 px-3 py-1 text-xs text-amber-200">
        <span className="h-2 w-2 animate-ping rounded-full bg-amber-400" />
        Reconectando señal...
      </div>
    );
  }

  return (
    <div className="glass-pill inline-flex items-center gap-2 rounded-full border-rose-400/40 px-3 py-1 text-xs text-rose-200">
      <span className="h-2 w-2 rounded-full bg-rose-400" />
      Sin conexión — Tus QR guardados siguen visibles
    </div>
  );
}

/**
 * Tarjeta visual estandarizada para pagos pendientes o rechazados.
 */
export function PaymentStatusCard({
  status,
  message,
}: {
  status: "pending" | "rejected";
  message?: string;
}) {
  if (status === "pending") {
    return (
      <GlassCard accent="orange" className="space-y-2">
        <StatusBadge label="Pago pendiente de confirmación" tone="warning" />
        <p className="text-sm text-zinc-200">
          {message ??
            "Estamos aguardando la confirmación oficial de Mercado Pago. Apenas se acredite emitiremos tus QR individuales."}
        </p>
      </GlassCard>
    );
  }

  return (
    <GlassCard accent="danger" className="space-y-2">
      <StatusBadge label="Pago rechazado" tone="danger" />
      <p className="text-sm text-zinc-200">
        {message ??
          "El pago no pudo procesarse en Mercado Pago. No se emitieron QR ni se realizó ningún cargo definitivo."}
      </p>
    </GlassCard>
  );
}
