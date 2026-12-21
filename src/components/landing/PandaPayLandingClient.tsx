"use client";

import { useEffect, useRef, useState } from "react";
import { PandaLogo } from "@/components/brand/PandaLogo";
import {
  HeroAdminStaffScreen,
  HeroAppScreensPhone,
} from "@/components/landing/AppScreensShowcase";
import {
  InteractiveTiltCard,
  MagneticLink,
} from "@/components/landing/InteractiveTiltCard";
import { DynamicNightBackdrop } from "@/components/client/DynamicNightBackdrop";

const APP_URL = "https://pandapay-peach.vercel.app";
const CONTACT_EMAIL = "contacto@paypanda.online";

type LandingView = "clients" | "venues";

const VIEW_CONTENT: Record<
  LandingView,
  {
    badge: string;
    titleStart: string;
    titleHighlight: string;
    titleEnd: string;
    subtitle: string;
    primaryLabel: string;
    primaryHref: string;
    secondaryLabel: string;
    secondaryHref: string;
    cards: Array<{ num: string; title: string; body: string; glow: string }>;
  }
> = {
  clients: {
    badge: "Para Público Nocturno • App Clientes",
    titleStart: "Tu noche ",
    titleHighlight: "sin filas",
    titleEnd: " en puerta ni barra.",
    subtitle:
      "Descubrí boliches cercanos en mapa, comprá tus entradas y tragos con Mercado Pago y presentá cada QR individual con PIN de 3 dígitos.",
    primaryLabel: "Ingresar a PandaPay",
    primaryHref: APP_URL,
    secondaryLabel: "¿Tenés un boliche? 25 días gratis",
    secondaryHref: "#prueba-gratis",
    cards: [
      {
        num: "01",
        title: "Mapa y boliches cerca",
        body: "Mirá locales abiertos, galería, redes sociales y precios reales antes de salir.",
        glow: "rgba(255, 107, 43, 0.25)",
      },
      {
        num: "02",
        title: "1 unidad = 1 QR individual",
        body: "Cada entrada y consumición trae su propio QR en Mis QRs (usable offline en PWA).",
        glow: "rgba(168, 85, 247, 0.25)",
      },
      {
        num: "03",
        title: "Barra rápida con PIN",
        body: "Validá con PIN de 3 dígitos y seguí tu pedido en vivo con Panda Bartender.",
        glow: "rgba(249, 212, 58, 0.22)",
      },
    ],
  },
  venues: {
    badge: "25 días de prueba gratis para boliches y eventos",
    titleStart: "Digitalizá tu boliche ",
    titleHighlight: "25 días gratis",
    titleEnd: " sin costo inicial.",
    subtitle:
      "Vendé entradas Generales/VIP y consumiciones con Mercado Pago (Split 1:N o Centralizado), controlá Puerta y Barra por separado y auditá todo.",
    primaryLabel: "Solicitar 25 días gratis",
    primaryHref: `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Quiero los 25 días de prueba gratis para mi boliche/evento")}`,
    secondaryLabel: "Abrir plataforma",
    secondaryHref: APP_URL,
    cards: [
      {
        num: "01",
        title: "25 días gratis de prueba",
        body: "Activación inmediata para boliches y productoras con eventos, tandas, preventas y pases FREE.",
        glow: "rgba(249, 212, 58, 0.28)",
      },
      {
        num: "02",
        title: "Puerta y Barra separados",
        body: "Escáner en pantalla completa con horarios de ingreso/egreso del staff y PIN antifraude.",
        glow: "rgba(16, 185, 129, 0.24)",
      },
      {
        num: "03",
        title: "Auditoría clara y total",
        body: "Trazabilidad por persona de cada QR consumido, entradas emitidas, ítems y turnos de staff.",
        glow: "rgba(168, 85, 247, 0.28)",
      },
    ],
  },
};

export function PandaPayLandingClient() {
  const [view, setView] = useState<LandingView>("venues");
  const [copiedEmail, setCopiedEmail] = useState(false);
  const cursorGlowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    let nextX = 0;
    let nextY = 0;

    const flush = () => {
      rafId = 0;
      if (cursorGlowRef.current) {
        cursorGlowRef.current.style.transform = `translate3d(${nextX - 260}px, ${nextY - 260}px, 0)`;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      nextX = e.clientX;
      nextY = e.clientY;
      if (!rafId) {
        rafId = window.requestAnimationFrame(flush);
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
    };
  }, []);

  async function copyContactEmail() {
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2200);
    } catch {
      setCopiedEmail(false);
    }
  }

  const active = VIEW_CONTENT[view];

  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-x-clip bg-[#0B0A10] text-white">
      <DynamicNightBackdrop />

      {/* Spotlight ambiental interactivo */}
      <div
        ref={cursorGlowRef}
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-0 z-0 hidden h-[520px] w-[520px] rounded-full opacity-50 transition-opacity duration-300 will-change-transform lg:block"
        style={{
          background:
            "radial-gradient(circle, rgba(255,107,43,0.16) 0%, rgba(124,58,237,0.12) 42%, transparent 72%)",
        }}
      />

      {/* Navbar compacto */}
      <header className="sticky top-3 z-40 mx-auto w-full max-w-6xl px-4">
        <nav className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-2.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <PandaLogo variant="icon" priority />
            <span className="text-base font-extrabold tracking-tight">
              <span className="text-white">Panda</span>
              <span className="text-[#FF8A3D]">Pay</span>
            </span>
          </div>

          {/* Interruptor claro entre Clientes y Boliches y Eventos */}
          <div
            role="tablist"
            aria-label="Cambiar vista de plataforma"
            className="inline-flex rounded-xl border border-white/15 bg-black/50 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === "clients"}
              onClick={() => setView("clients")}
              className={`cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                view === "clients"
                  ? "bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] text-white shadow"
                  : "text-zinc-300 hover:text-white"
              }`}
            >
              Clientes
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "venues"}
              onClick={() => setView("venues")}
              className={`cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                view === "venues"
                  ? "bg-gradient-to-r from-[#7C3AED] to-[#FF6B2B] text-white shadow"
                  : "text-zinc-300 hover:text-white"
              }`}
            >
              Boliches y Eventos
            </button>
          </div>

          <MagneticLink
            href={APP_URL}
            className="btn-pandapay-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-[0_0_24px_rgba(255,107,43,0.4)] hover:brightness-110"
          >
            <span>Abrir App</span>
            <span aria-hidden="true">→</span>
          </MagneticLink>
        </nav>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-6xl space-y-8 px-4 py-8">
        {/* SECCIÓN 1 (FIJA Y CORTA): HERO + PANTALLA SEGÚN INTERRUPTOR */}
        <section className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="space-y-4 lg:col-span-7">
            <div className="inline-flex flex-wrap items-center gap-2">
              <span className="glass-pill inline-flex items-center gap-2 rounded-full border-[#F9D43A]/45 bg-[#F9D43A]/10 px-3.5 py-1 text-xs font-bold text-[#F9D43A]">
                <span className="h-2 w-2 rounded-full bg-[#F9D43A]" />
                25 días de prueba gratis para boliches y eventos
              </span>
              <span className="glass-pill rounded-full px-3 py-1 text-[11px] font-semibold text-zinc-200">
                {active.badge}
              </span>
            </div>

            <h1 className="text-3xl leading-[1.08] font-black tracking-tight text-white sm:text-5xl">
              {active.titleStart}
              <span className="bg-gradient-to-r from-[#FF6B2B] via-[#FF8A3D] to-[#F9D43A] bg-clip-text text-transparent">
                {active.titleHighlight}
              </span>
              {active.titleEnd}
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-zinc-300">
              {active.subtitle}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <MagneticLink
                href={active.primaryHref}
                className="btn-pandapay-primary inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold text-white shadow-[0_10px_30px_rgba(255,107,43,0.45)] hover:brightness-110"
              >
                <span>{active.primaryLabel}</span>
                <span aria-hidden="true">→</span>
              </MagneticLink>

              <button
                type="button"
                onClick={() =>
                  setView(view === "clients" ? "venues" : "clients")
                }
                className="glass-card cursor-pointer rounded-2xl px-5 py-3 text-xs font-bold text-white transition hover:border-[#A855F7]/50 hover:bg-white/10 sm:text-sm"
              >
                {view === "clients"
                  ? "Ver vista Boliches y Eventos"
                  : "Ver vista Clientes"}
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            {view === "clients" ? (
              <HeroAppScreensPhone />
            ) : (
              <HeroAdminStaffScreen />
            )}
          </div>
        </section>

        {/* SECCIÓN 2 (FIJA Y CORTA): 3 PUNTOS CLAVE DE LA VISTA SELECCIONADA */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {active.cards.map((card) => (
            <InteractiveTiltCard
              key={`${view}-${card.num}`}
              maxTilt={7}
              glowColor={card.glow}
              className="p-5"
            >
              <div className="space-y-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#FF6B2B] to-[#7C3AED] font-mono text-xs font-black text-white">
                  {card.num}
                </span>
                <h2 className="text-base font-extrabold text-white">
                  {card.title}
                </h2>
                <p className="text-xs leading-relaxed text-zinc-300">
                  {card.body}
                </p>
              </div>
            </InteractiveTiltCard>
          ))}
        </section>

        {/* SECCIÓN 3 (FIJA Y CORTA): OFERTA 25 DÍAS GRATIS + CONTACTO */}
        <section id="prueba-gratis">
          <InteractiveTiltCard
            maxTilt={4}
            glowColor="rgba(249, 212, 58, 0.25)"
            className="p-5 sm:p-6"
          >
            <div className="flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-center">
              <div className="space-y-1">
                <p className="text-xs font-bold text-[#F9D43A] uppercase">
                  Oferta lanzamiento • 25 días gratis
                </p>
                <h2 className="text-lg font-black text-white sm:text-xl">
                  ¿Tenés un boliche o evento? Probalo 25 días gratis.
                </h2>
                <p className="text-xs text-zinc-300">
                  Escribinos a{" "}
                  <strong className="text-white">{CONTACT_EMAIL}</strong> para
                  activar tu entorno hoy mismo.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <MagneticLink
                  href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("25 días de prueba gratis PandaPay")}`}
                  className="btn-pandapay-primary inline-flex items-center rounded-xl px-4 py-2.5 text-xs font-extrabold text-white"
                >
                  Solicitar 25 días gratis
                </MagneticLink>

                <button
                  type="button"
                  onClick={copyContactEmail}
                  className="glass-pill cursor-pointer rounded-xl px-4 py-2.5 text-xs font-bold text-white hover:bg-white/15"
                >
                  {copiedEmail ? "¡Email copiado!" : "Copiar email"}
                </button>

                <MagneticLink
                  href={APP_URL}
                  className="rounded-xl border border-white/20 bg-white/[0.06] px-4 py-2.5 text-xs font-bold text-white hover:bg-white/15"
                >
                  Ir a la App →
                </MagneticLink>
              </div>
            </div>
          </InteractiveTiltCard>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/10 py-4 text-center text-xs text-zinc-400">
        <p>
          <strong className="text-white">PandaPay</strong> •{" "}
          <span className="text-[#FF8A3D]">paypanda.online</span> • 25 días de
          prueba gratis para boliches y eventos
        </p>
      </footer>
    </div>
  );
}
