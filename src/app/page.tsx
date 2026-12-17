import Link from "next/link";
import { PandaLogo } from "@/components/brand/PandaLogo";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col justify-between px-4 py-8 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <PandaLogo variant="horizontal" priority className="max-w-[230px]" />
        <div className="flex items-center gap-2">
          <StatusBadge label="Etapa 1 • Base Estructural" tone="violet" />
        </div>
      </header>

      <section className="my-10 space-y-8">
        <div className="space-y-4">
          <StatusBadge label="Experiencia Nocturna Liquid Glass" tone="orange" />
          <h1 className="max-w-2xl text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            Entradas y consumiciones{" "}
            <span className="bg-gradient-to-r from-[#FF6B2B] via-[#FF8A3D] to-[#A855F7] bg-clip-text text-transparent">
              sin filas ni demoras
            </span>
          </h1>
          <p className="max-w-2xl text-sm text-zinc-300 sm:text-base">
            Descubrí boliches cercanos, elegí tus entradas y tragos en secciones
            separadas y recibí un código QR individual de un solo uso por cada
            unidad comprada.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <GlassCard accent="orange" className="flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <StatusBadge label="App Clientes" tone="orange" />
              <h2 className="text-lg font-bold text-white">
                Explorar boliches
              </h2>
              <p className="text-sm text-zinc-300">
                Búsqueda por cercanía, detalle del local con pestañas separadas de{" "}
                <strong className="text-white">Entradas</strong> y{" "}
                <strong className="text-white">Consumiciones</strong> y billetera
                QR offline.
              </p>
            </div>
            <Link
              href="/explorar"
              className="btn-pandapay-primary inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-95"
            >
              Ver entorno clientes
            </Link>
          </GlassCard>

          <GlassCard accent="violet" className="flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <StatusBadge label="Panel Boliche" tone="violet" />
              <h2 className="text-lg font-bold text-white">
                Dueños y Encargados
              </h2>
              <p className="text-sm text-zinc-300">
                Control aislado de catálogo, eventos recurrentes, equipo y
                consulta de modalidades de cobro (Split 1:N / Centralizado).
              </p>
            </div>
            <Link
              href="/admin/finanzas"
              className="glass-pill inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10"
            >
              Ver panel del dueño
            </Link>
          </GlassCard>

          <GlassCard className="flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <StatusBadge label="Superadministrador" tone="neutral" />
              <h2 className="text-lg font-bold text-white">
                Control Global PandaPay
              </h2>
              <p className="text-sm text-zinc-300">
                Cuenta única privada sin registro público para aprobar cambios de
                modalidad, comisiones, transferencias 24 h y auditorías.
              </p>
            </div>
            <Link
              href="/superadmin"
              className="glass-pill inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold text-zinc-200 transition hover:bg-white/10"
            >
              Ver entorno Superadmin
            </Link>
          </GlassCard>
        </div>
      </section>

      <footer className="flex flex-col items-center gap-3 border-t border-white/10 pt-6 text-center">
        <p className="text-xs text-zinc-400">
          PandaPay • Entorno preparado para integración progresiva por etapas
        </p>
        <Link
          href="/staff/login"
          className="text-xs font-medium text-zinc-400 underline decoration-white/25 underline-offset-4 transition hover:text-[#FF8A3D]"
        >
          ¿Sos parte del staff? Ingresá acá
        </Link>
      </footer>
    </main>
  );
}
