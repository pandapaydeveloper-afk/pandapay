import Link from "next/link";
import { InteractivePandaToken } from "@/components/brand/InteractivePandaToken";
import { DynamicNightBackdrop } from "@/components/client/DynamicNightBackdrop";
import { VenuePartnerModal } from "@/components/client/VenuePartnerModal";

export default function HomePage() {
  return (
    <main className="relative mx-auto flex min-h-screen w-full max-w-xl flex-col justify-between px-5 py-7 sm:px-6">
      <DynamicNightBackdrop />

      {/* Cabecera limpia exclusiva para clientes */}
      <header className="flex items-center justify-between gap-3">
        <span className="glass-pill rounded-full px-3 py-1 text-[11px] font-semibold text-zinc-200">
          Noches sin filas
        </span>
        <Link
          href="/login"
          className="glass-pill rounded-full px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-white/10"
        >
          Mi cuenta
        </Link>
      </header>

      {/* Centro protagonista: Ficha interactiva PandaPay */}
      <section className="my-8 flex flex-col items-center space-y-7 text-center">
        <InteractivePandaToken />

        <div className="space-y-3">
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Entradas y consumiciones{" "}
            <span className="bg-gradient-to-r from-[#FF6B2B] via-[#FF8A3D] to-[#A855F7] bg-clip-text text-transparent">
              al instante
            </span>
          </h1>
          <p className="mx-auto max-w-md text-sm text-zinc-300">
            Encontrá boliches cerca tuyo, comprá tus entradas y tragos desde el
            celular y presentá tus códigos QR individuales.
          </p>
        </div>

        {/* Acciones principales para clientes + botón visible para staff */}
        <div className="flex w-full max-w-sm flex-col gap-3">
          <Link
            href="/explorar"
            className="btn-pandapay-primary w-full rounded-2xl px-5 py-3.5 text-center text-sm font-bold text-white transition hover:opacity-95"
          >
            Explorar boliches cercanos
          </Link>

          <Link
            href="/login"
            className="glass-card w-full rounded-2xl px-5 py-3 text-center text-sm font-semibold text-white transition hover:bg-white/10"
          >
            Ingresar o registrarme
          </Link>

          <Link
            href="/staff/login"
            className="glass-pill mt-1 inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-[#FF6B2B]/35 px-4 py-2.5 text-xs font-semibold text-[#FF8A3D] transition hover:bg-[#FF6B2B]/15"
          >
            <span>¿Sos parte del staff? Ingresá acá</span>
          </Link>
        </div>
      </section>

      {/* Pie exclusivo con enlace para boliches */}
      <footer className="flex flex-col items-center gap-2 border-t border-white/10 pt-5 text-center">
        <VenuePartnerModal />
      </footer>
    </main>
  );
}
