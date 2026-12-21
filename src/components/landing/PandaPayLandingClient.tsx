"use client";

import { useEffect, useRef, useState } from "react";
import { PandaLogo } from "@/components/brand/PandaLogo";
import {
  HeroAppScreensPhone,
  PlatformScreensSection,
} from "@/components/landing/AppScreensShowcase";
import {
  InteractiveTiltCard,
  MagneticLink,
} from "@/components/landing/InteractiveTiltCard";
import { DynamicNightBackdrop } from "@/components/client/DynamicNightBackdrop";

const APP_URL = "https://pandapay-peach.vercel.app";
const CONTACT_EMAIL = "contacto@paypanda.online";

const FIXED_BENEFITS = [
  {
    audience: "Boliches y Eventos",
    title: "25 días gratis de prueba",
    description:
      "Activá tu establecimiento o evento sin costo inicial y empezá a vender entradas y tragos con QR.",
    glow: "rgba(249, 212, 58, 0.28)",
  },
  {
    audience: "Boliches y Eventos",
    title: "Mercado Pago Split o Centralizado",
    description:
      "Cobros transparentes, cupos Generales/VIP, preventas con % OFF y roles separados para puerta y barra.",
    glow: "rgba(168, 85, 247, 0.28)",
  },
  {
    audience: "Público",
    title: "Entradas y barra sin hacer fila",
    description:
      "Comprá desde el celular y retirá tragos al instante mostrando tu QR junto al PIN de 3 dígitos.",
    glow: "rgba(255, 107, 43, 0.28)",
  },
  {
    audience: "Público",
    title: "1 unidad = 1 QR individual",
    description:
      "Tus pases ordenados por boliche en Mis QRs, disponibles offline y listos para validar en 1 segundo.",
    glow: "rgba(16, 185, 129, 0.22)",
  },
];

const STEPS = [
  {
    num: "01",
    title: "Activás tu boliche en minutos",
    body: "Cargás tu marca, eventos, tandas y carta de barra con 25 días gratis de prueba.",
  },
  {
    num: "02",
    title: "El público compra vía Mercado Pago",
    body: "Cada entrada y trago emite un QR individual y su PIN de 3 dígitos.",
  },
  {
    num: "03",
    title: "Validás en puerta y barra sin filas",
    body: "Escaneo en pantalla completa con control estricto anti doble uso.",
  },
];

export function PandaPayLandingClient() {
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

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#0B0A10] text-white">
      <DynamicNightBackdrop />

      {/* Spotlight ambiental interactivo */}
      <div
        ref={cursorGlowRef}
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-0 z-0 hidden h-[520px] w-[520px] rounded-full opacity-55 transition-opacity duration-300 will-change-transform lg:block"
        style={{
          background:
            "radial-gradient(circle, rgba(255,107,43,0.16) 0%, rgba(124,58,237,0.12) 42%, transparent 72%)",
        }}
      />

      {/* Navbar flotante */}
      <header className="sticky top-3 z-40 mx-auto max-w-6xl px-4">
        <nav className="glass-card flex items-center justify-between gap-3 rounded-2xl px-4 py-2.5 sm:px-5">
          <a
            href="#inicio"
            className="group flex items-center gap-2.5 transition-transform duration-200 hover:scale-[1.02]"
          >
            <PandaLogo variant="icon" priority />
            <span className="text-base font-extrabold tracking-tight">
              <span className="text-white">Panda</span>
              <span className="text-[#FF8A3D]">Pay</span>
            </span>
          </a>

          <div className="hidden items-center gap-1 md:flex">
            {[
              { label: "Pantallas", href: "#pantallas" },
              { label: "Beneficios", href: "#beneficios" },
              { label: "Cómo funciona", href: "#como-funciona" },
              { label: "25 días gratis", href: "#contacto" },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="rounded-xl px-3.5 py-1.5 text-xs font-semibold text-zinc-300 transition-all duration-200 hover:bg-white/10 hover:text-white"
              >
                {item.label}
              </a>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <a
              href="#contacto"
              className="hidden rounded-xl border border-[#F9D43A]/40 bg-[#F9D43A]/10 px-3.5 py-2 text-xs font-bold text-[#F9D43A] transition hover:bg-[#F9D43A]/20 sm:inline-flex"
            >
              25 días gratis
            </a>
            <MagneticLink
              href={APP_URL}
              className="btn-pandapay-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-[0_0_24px_rgba(255,107,43,0.4)] hover:brightness-110"
            >
              <span>Abrir App</span>
              <span aria-hidden="true">→</span>
            </MagneticLink>
          </div>
        </nav>
      </header>

      <main className="relative z-10">
        {/* SECCIÓN 1: HERO CORTO + PRUEBA 25 DÍAS GRATIS */}
        <section
          id="inicio"
          className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 pt-10 pb-12 sm:pt-14 lg:grid-cols-12 lg:gap-12"
        >
          <div className="space-y-5 lg:col-span-7">
            <div className="glass-pill inline-flex items-center gap-2.5 rounded-full border-[#F9D43A]/45 bg-[#F9D43A]/10 px-3.5 py-1.5 text-xs font-bold text-[#F9D43A]">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#F9D43A]" />
              <span>25 días gratis de prueba para boliches y eventos</span>
            </div>

            <h1 className="text-4xl leading-[1.06] font-black tracking-tight text-white sm:text-5xl lg:text-6xl">
              Tu noche{" "}
              <span className="bg-gradient-to-r from-[#FF6B2B] via-[#FF8A3D] to-[#F9D43A] bg-clip-text text-transparent">
                sin filas.
              </span>{" "}
              <br />
              Tu boliche{" "}
              <span className="bg-gradient-to-r from-[#A855F7] to-[#FF6B2B] bg-clip-text text-transparent">
                en tiempo real.
              </span>
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-zinc-300 sm:text-base">
              Entradas, consumiciones en barra y QR individuales con Mercado
              Pago. Probá PandaPay{" "}
              <strong className="text-[#F9D43A]">25 días gratis</strong> en tu
              boliche o evento.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <MagneticLink
                href="#contacto"
                className="btn-pandapay-primary inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-extrabold text-white shadow-[0_12px_35px_rgba(255,107,43,0.45)] hover:brightness-110"
              >
                <span>Probar 25 días gratis</span>
                <span aria-hidden="true">→</span>
              </MagneticLink>

              <MagneticLink
                href={APP_URL}
                strength={7}
                className="glass-card inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-bold text-white hover:border-[#A855F7]/50 hover:bg-white/10"
              >
                <span>Ingresar a la App</span>
              </MagneticLink>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-2 sm:max-w-lg">
              {[
                { val: "25 días", label: "Gratis boliches y eventos" },
                { val: "1 = 1", label: "QR único por unidad" },
                { val: "3 díg.", label: "PIN exprés en barra" },
              ].map((stat) => (
                <InteractiveTiltCard
                  key={stat.label}
                  maxTilt={10}
                  className="rounded-2xl p-3"
                >
                  <p className="text-lg font-black text-[#FF8A3D] sm:text-xl">
                    {stat.val}
                  </p>
                  <p className="text-[11px] leading-tight text-zinc-300">
                    {stat.label}
                  </p>
                </InteractiveTiltCard>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5">
            <HeroAppScreensPhone />
          </div>
        </section>

        {/* SECCIÓN 2: PANTALLAS REALES (CLIENTE VS ADMIN Y STAFF) */}
        <PlatformScreensSection />

        {/* SECCIÓN 3: BENEFICIOS FIJOS CORTOS */}
        <section id="beneficios" className="mx-auto max-w-6xl px-4 py-12">
          <div className="space-y-1.5">
            <p className="text-xs font-bold tracking-widest text-[#FF8A3D] uppercase">
              Todo en secciones claras
            </p>
            <h2 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
              Pensado para boliches, eventos y público
            </h2>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FIXED_BENEFITS.map((card) => (
              <InteractiveTiltCard
                key={card.title}
                glowColor={card.glow}
                className="p-5"
              >
                <div className="flex h-full flex-col justify-between space-y-3">
                  <div className="space-y-2">
                    <span className="glass-pill inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-[#FF8A3D] uppercase">
                      {card.audience}
                    </span>
                    <h3 className="text-base font-extrabold text-white">
                      {card.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-zinc-300">
                      {card.description}
                    </p>
                  </div>
                  <div className="h-0.5 w-10 rounded-full bg-gradient-to-r from-[#FF6B2B] to-[#A855F7] transition-all duration-300 group-hover:w-full" />
                </div>
              </InteractiveTiltCard>
            ))}
          </div>
        </section>

        {/* SECCIÓN 4: CÓMO FUNCIONA EN 3 PASOS */}
        <section id="como-funciona" className="mx-auto max-w-6xl px-4 py-10">
          <div className="space-y-1.5 text-center">
            <p className="text-xs font-bold tracking-widest text-[#A855F7] uppercase">
              Sin fricción
            </p>
            <h2 className="text-2xl font-black text-white sm:text-3xl">
              Cómo funciona en 3 pasos
            </h2>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
            {STEPS.map((step) => (
              <InteractiveTiltCard
                key={step.num}
                maxTilt={7}
                glowColor="rgba(255, 107, 43, 0.25)"
                className="h-full p-5"
              >
                <div className="space-y-2.5">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#FF6B2B] to-[#7C3AED] font-mono text-xs font-black text-white">
                    {step.num}
                  </span>
                  <h3 className="text-sm font-extrabold text-white sm:text-base">
                    {step.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-zinc-300">
                    {step.body}
                  </p>
                </div>
              </InteractiveTiltCard>
            ))}
          </div>
        </section>

        {/* SECCIÓN 5: CTA PRUEBA 25 DÍAS GRATIS */}
        <section id="contacto" className="mx-auto max-w-5xl px-4 pt-6 pb-14">
          <InteractiveTiltCard
            maxTilt={5}
            glowColor="rgba(249, 212, 58, 0.26)"
            className="p-6 sm:p-8"
          >
            <div className="flex flex-col items-start justify-between gap-5 lg:flex-row lg:items-center">
              <div className="max-w-xl space-y-2">
                <span className="glass-pill inline-block rounded-full border-[#F9D43A]/45 bg-[#F9D43A]/10 px-3 py-1 text-[11px] font-bold text-[#F9D43A]">
                  25 días gratis para boliches y eventos
                </span>
                <h2 className="text-2xl font-black text-white sm:text-3xl">
                  Activá PandaPay 25 días gratis hoy mismo
                </h2>
                <p className="text-xs leading-relaxed text-zinc-300 sm:text-sm">
                  Escribinos con el nombre de tu boliche o evento para habilitar
                  tu entorno multi-tenant con entradas, barra y QR al instante.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <MagneticLink
                  href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Quiero probar PandaPay 25 días gratis en mi boliche/evento")}`}
                  className="btn-pandapay-primary inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-xs font-extrabold text-white shadow-[0_10px_28px_rgba(255,107,43,0.45)] hover:brightness-110 sm:text-sm"
                >
                  <span>Solicitar prueba ({CONTACT_EMAIL})</span>
                </MagneticLink>

                <button
                  type="button"
                  onClick={copyContactEmail}
                  className="glass-pill cursor-pointer rounded-2xl px-4 py-3 text-xs font-bold text-white transition hover:bg-white/15"
                >
                  {copiedEmail ? "¡Email copiado!" : "Copiar email"}
                </button>

                <MagneticLink
                  href={APP_URL}
                  strength={7}
                  className="rounded-2xl border border-white/20 bg-white/[0.06] px-5 py-3 text-xs font-bold text-white hover:bg-white/15 sm:text-sm"
                >
                  Ir a la App →
                </MagneticLink>
              </div>
            </div>
          </InteractiveTiltCard>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/10 py-5 text-center text-xs text-zinc-400">
        <p>
          <strong className="text-white">PandaPay</strong> •{" "}
          <span className="text-[#FF8A3D]">paypanda.online</span> • 25 días
          gratis para boliches y eventos
        </p>
      </footer>
    </div>
  );
}
