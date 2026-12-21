import Link from "next/link";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { MANAGER_PERMISSIONS_CATALOG } from "@/lib/permissions/catalog";
import { requireVenueAdminContext } from "@/modules/auth/server";

export default async function AdminHomePage() {
  const { actor, membership, venue, grantedPermissions, isSuperadminOverride } =
    await requireVenueAdminContext();

  const permLabels = new Map(
    MANAGER_PERMISSIONS_CATALOG.map((p) => [p.key, p.label]),
  );

  return (
    <div className="space-y-6">
      <GlassCard accent="violet" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs text-zinc-400">
              Establecimiento activo • Código Staff:{" "}
              <span className="font-mono font-semibold text-[#FF8A3D]">
                {venue.venue_code}
              </span>
            </p>
            <h1 className="text-2xl font-bold text-white">{venue.name}</h1>
          </div>
          <StatusBadge
            label={
              isSuperadminOverride
                ? "Dueño (Superadmin)"
                : membership.role === "owner"
                  ? "Dueño"
                  : "Encargado"
            }
            tone={membership.role === "owner" ? "orange" : "violet"}
          />
        </div>

        <p className="text-xs text-zinc-300">
          Sesión iniciada como{" "}
          <strong className="text-white">
            {actor.profile.full_name ?? actor.profile.email}
          </strong>
          . Tu acceso está estrictamente aislado a este boliche.
        </p>

        <div className="flex flex-wrap gap-1.5 pt-1">
          {grantedPermissions.map((key) => (
            <StatusBadge
              key={key}
              label={permLabels.get(key) ?? key}
              tone="neutral"
            />
          ))}
        </div>
      </GlassCard>

      <div className="grid gap-4 md:grid-cols-3">
        <GlassCard accent="violet" className="flex flex-col justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-white">
              Entradas y Preventas
            </h2>
            <p className="text-xs text-zinc-300">
              Fechas puntuales, noches recurrentes, horarios de ingreso y tandas
              de preventa con cupos.
            </p>
          </div>
          <Link
            href="/admin/entradas"
            className="glass-pill inline-flex justify-center rounded-xl px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
          >
            Gestionar entradas
          </Link>
        </GlassCard>

        <GlassCard accent="orange" className="flex flex-col justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-white">
              Consumiciones y Precios
            </h2>
            <p className="text-xs text-zinc-300">
              Categorías, tragos con foto, disponibilidad y edición rápida de
              precios.
            </p>
          </div>
          <Link
            href="/admin/consumiciones"
            className="glass-pill inline-flex justify-center rounded-xl px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
          >
            Gestionar consumiciones
          </Link>
        </GlassCard>

        <GlassCard className="flex flex-col justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-white">
              Boliche y Ubicación
            </h2>
            <p className="text-xs text-zinc-300">
              Editá fotos, descripción, dirección y coordenadas PostGIS para
              búsqueda por cercanía.
            </p>
          </div>
          <Link
            href="/admin/boliche"
            className="glass-pill inline-flex justify-center rounded-xl px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
          >
            Editar perfil del local
          </Link>
        </GlassCard>

        <GlassCard className="flex flex-col justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-white">
              Equipo y Permisos
            </h2>
            <p className="text-xs text-zinc-300">
              Creá usuarios y contraseñas internos para barra y puerta, y
              administrá los checkboxes de encargados.
            </p>
          </div>
          <Link
            href="/admin/equipo"
            className="glass-pill inline-flex justify-center rounded-xl px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
          >
            Gestionar equipo
          </Link>
        </GlassCard>

        <GlassCard accent="orange" className="flex flex-col justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-white">
              Entradas y Tragos FREE
            </h2>
            <p className="text-xs text-zinc-300">
              Otorgá cortesías FREE sin cargo en entradas o consumiciones
              directamente por email o DNI.
            </p>
          </div>
          <Link
            href="/admin/cortesias"
            className="glass-pill inline-flex justify-center rounded-xl px-4 py-2 text-xs font-semibold text-[#FF8A3D] hover:bg-white/10"
          >
            Dar pases FREE
          </Link>
        </GlassCard>

        <GlassCard accent="orange" className="flex flex-col justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-white">
              Finanzas y Liquidaciones
            </h2>
            <p className="text-xs text-zinc-300">
              Consultá ventas brutas, aranceles reales de Mercado Pago, neto,
              liquidaciones recibidas y modalidades habilitadas.
            </p>
          </div>
          <Link
            href="/admin/finanzas"
            className="btn-pandapay-primary inline-flex justify-center rounded-xl px-4 py-2 text-xs font-semibold text-white"
          >
            Ver finanzas y cobros
          </Link>
        </GlassCard>

        <GlassCard className="flex flex-col justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-white">
              Auditoría del Boliche
            </h2>
            <p className="text-xs text-zinc-300">
              Revisá las acciones administrativas, altas de personal y cambios
              de modalidad registrados.
            </p>
          </div>
          <Link
            href="/admin/auditoria"
            className="glass-pill inline-flex justify-center rounded-xl px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
          >
            Ver auditoría
          </Link>
        </GlassCard>
      </div>
    </div>
  );
}
