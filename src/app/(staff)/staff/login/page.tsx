import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";

export default function StaffLoginShellPage() {
  return (
    <div className="space-y-5">
      <GlassCard accent="orange" className="space-y-4">
        <div className="space-y-1.5">
          <StatusBadge label="Credenciales internas sin email" tone="violet" />
          <h1 className="text-xl font-bold text-white">Ingreso del Staff</h1>
          <p className="text-xs text-zinc-300">
            El acceso operativo se realiza con el código del boliche, usuario y
            contraseña creados por el dueño. No existe registro libre de
            empleados.
          </p>
        </div>

        <form className="space-y-3" aria-label="Estructura de acceso del staff">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-zinc-300">
              Código del boliche
            </label>
            <input
              type="text"
              disabled
              placeholder="Ej: NEON01"
              className="w-full rounded-xl border border-white/15 bg-black/35 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 disabled:opacity-70"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-zinc-300">
              Usuario
            </label>
            <input
              type="text"
              disabled
              placeholder="Ej: barra_lucas"
              className="w-full rounded-xl border border-white/15 bg-black/35 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 disabled:opacity-70"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-zinc-300">
              Contraseña
            </label>
            <input
              type="password"
              disabled
              placeholder="••••••••"
              className="w-full rounded-xl border border-white/15 bg-black/35 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 disabled:opacity-70"
            />
          </div>

          <button
            type="button"
            disabled
            className="btn-pandapay-primary w-full cursor-not-allowed rounded-xl px-4 py-2.5 text-sm font-semibold text-white opacity-60"
          >
            Autenticación disponible en Etapa 2
          </button>
        </form>
      </GlassCard>

      <div className="grid grid-cols-2 gap-3">
        <GlassCard accent="violet" className="p-4">
          <p className="text-xs font-semibold text-[#C4B5FD]">Puerta</p>
          <p className="mt-1 text-xs text-zinc-300">
            Solo valida QR de entradas. Bloqueado para barra.
          </p>
        </GlassCard>
        <GlassCard accent="orange" className="p-4">
          <p className="text-xs font-semibold text-[#FF8A3D]">Barra</p>
          <p className="mt-1 text-xs text-zinc-300">
            Solo valida QR de consumiciones. Bloqueado para puerta.
          </p>
        </GlassCard>
      </div>
    </div>
  );
}
