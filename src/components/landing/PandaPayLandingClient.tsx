"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { PandaLogo } from "@/components/brand/PandaLogo";
import {
  InteractiveTiltCard,
  MagneticLink,
} from "@/components/landing/InteractiveTiltCard";
import { DynamicNightBackdrop } from "@/components/client/DynamicNightBackdrop";

const APP_URL = "https://pandapay-peach.vercel.app";
const CONTACT_EMAIL = "contacto@paypanda.online";

const MARQUEE_ITEMS = [
  "Entradas Generales & VIP",
  "Preventas con Cupo Real",
  "Consumiciones en Barra Sin Fila",
  "QR Individuales Infalsificables",
  "PIN Exprés de 3 Dígitos",
  "Split Payments Mercado Pago",
  "Control de Puerta & Barra Separados",
  "Multi-Boliche 100% Aislado",
];

type AudienceMode = "venues" | "clients";
type PreviewPassTab = "vip" | "bar" | "validated";

const PREVIEW_PASSES: Record<
  PreviewPassTab,
  {
    badge: string;
    badgeTone: string;
    title: string;
    subtitle: string;
    pin: string;
    meta: string;
    statusLabel: string;
    accentGlow: string;
  }
> = {
  vip: {
    badge: "ENTRADA VIP",
    badgeTone: "bg-[#A855F7]/20 text-[#E9D5FF] border-[#A855F7]/45",
    title: "Noche Electrónica • Sector VIP",
    subtitle: "Desbloqueo inteligente 30 min antes de puertas",
    pin: "VIP-01",
    meta: "Sáb 23:55 • Puerta Norte • Uso único",
    statusLabel: "QR listo para escanear",
    accentGlow: "rgba(168, 85, 247, 0.34)",
  },
  bar: {
    badge: "BARRA SIN FILA",
    badgeTone: "bg-[#FF6B2B]/20 text-[#FFD6C4] border-[#FF6B2B]/45",
    title: "2x Fernet Branca Grande",
    subtitle: "Mostrá tu PIN al bartender y retirá al instante",
    pin: "PIN 482",
    meta: "Barra Central • Liberación doble segura",
    statusLabel: "Preparando en barra",
    accentGlow: "rgba(255, 107, 43, 0.34)",
  },
  validated: {
    badge: "VALIDADO EN 0.4s",
    badgeTone: "bg-emerald-500/20 text-emerald-200 border-emerald-400/45",
    title: "Pase Consumido & Auditado",
    subtitle: "Registro instantáneo en caja y auditoría del boliche",
    pin: "OK ✓",
    meta: "Validado por Staff • Sin doble uso",
    statusLabel: "Entrega confirmada",
    accentGlow: "rgba(16, 185, 129, 0.28)",
  },
};

const BENEFITS_BY_AUDIENCE: Record<
  AudienceMode,
  Array<{
    tag: string;
    title: string;
    description: string;
    glow: string;
  }>
> = {
  venues: [
    {
      tag: "Cobros Reales",
      title: "Mercado Pago Split o Centralizado",
      description:
        "Cada boliche opera con Split 1:N automático o cobro centralizado transparente, con aranceles, comisiones y liquidaciones auditables.",
      glow: "rgba(255, 107, 43, 0.28)",
    },
    {
      tag: "Cero Fraude",
      title: "1 Unidad = 1 QR Individual",
      description:
        "Si un cliente compra 3 entradas o 5 tragos, recibe 3 o 5 QRs únicos validados atómicamente en servidor.",
      glow: "rgba(168, 85, 247, 0.28)",
    },
    {
      tag: "Barra Veloz",
      title: "PIN Exprés de 3 Dígitos + Liberación Doble",
      description:
        "El bartender confirma con el PIN al instante y libera el pase recién al entregar el trago, evitando entregas duplicadas.",
      glow: "rgba(249, 212, 58, 0.22)",
    },
    {
      tag: "Control Total",
      title: "Puerta, Barra y Dueño Separados",
      description:
        "El personal de puerta solo valida entradas y el de barra solo tragos. Vos ves ventas, stock y auditoría en tiempo real.",
      glow: "rgba(124, 58, 237, 0.28)",
    },
    {
      tag: "Tu Marca",
      title: "Perfil Propio, Galería y Marca de Agua",
      description:
        "Subí tus logos, carrusel de fotos, video promocional, redes sociales y horarios fijos con ventas sincronizadas.",
      glow: "rgba(255, 138, 61, 0.28)",
    },
    {
      tag: "Anticipadas",
      title: "Tandas, Preventas y Desbloqueo 30m",
      description:
        "Configurá tandas con stock límite, promos % OFF en tragos anticipados y activación segura del QR minutos antes de abrir.",
      glow: "rgba(16, 185, 129, 0.22)",
    },
  ],
  clients: [
    {
      tag: "Cerca Tuyo",
      title: "Descubrí Boliches en Lista y Mapa",
      description:
        "Encontrá los locales abiertos cerca de tu ubicación, mirá su perfil, fotos, horarios y precios reales antes de salir.",
      glow: "rgba(255, 107, 43, 0.28)",
    },
    {
      tag: "Pagá Fácil",
      title: "Checkout Directo con Mercado Pago",
      description:
        "Comprá tus entradas Generales o VIP y combiná tus tragos favoritos en una sola compra segura desde el celular.",
      glow: "rgba(168, 85, 247, 0.28)",
    },
    {
      tag: "Sin Filas",
      title: "Pedí en Barra y Retirá con PIN",
      description:
        "Olvidate de hacer fila para pagar en caja. Presentás tu QR + código de 3 dígitos y retirás tu trago al toque.",
      glow: "rgba(249, 212, 58, 0.22)",
    },
    {
      tag: "Ordenado",
      title: "Billetera Mis QRs Agrupada por Boliche",
      description:
        "Todos tus pases disponibles separados por local, con contador activo, estado en vivo y modo offline PWA.",
      glow: "rgba(124, 58, 237, 0.28)",
    },
    {
      tag: "Acceso Rápido",
      title: "Ingresá con Google o tu Cuenta",
      description:
        "Creá tu perfil en segundos y tené siempre a mano tus entradas, historial de compras y comprobantes.",
      glow: "rgba(255, 138, 61, 0.28)",
    },
    {
      tag: "Transparencia",
      title: "Promos Reales y Stock al Instante",
      description:
        "Aprovechá tandas preventa y combos anticipados con descuento aplicado automáticamente en tu carrito.",
      glow: "rgba(16, 185, 129, 0.22)",
    },
  ],
};

const STEPS = [
  {
    num: "01",
    title: "Elegís boliche, entradas y tragos",
    body: "Explorás locales por cercanía o mapa, seleccionás tandas Generales o VIP y sumás consumiciones anticipadas.",
  },
  {
    num: "02",
    title: "Pagás con Mercado Pago al instante",
    body: "Cada unidad comprada genera su propio QR individual criptográfico y su PIN único de 3 dígitos para barra.",
  },
  {
    num: "03",
    title: "Escaneás en puerta o barra sin hacer fila",
    body: "El staff valida en menos de un segundo desde su celular, con trazabilidad total y cero duplicaciones.",
  },
];

const FAQS = [
  {
    q: "¿Cómo funciona la validación en barra sin que se sirva dos veces?",
    a: "Cada consumición tiene un QR único más un PIN de 3 dígitos. Al escanearlo, el QR entra en estado 'Preparando' y recién se consume por completo cuando el bartender confirma la entrega física. Si el cliente cambia de barra, el bartender puede cancelar la preparación sin anular el pase.",
  },
  {
    q: "¿Cómo recibe el dinero cada boliche?",
    a: "PandaPay admite cobro mediante Mercado Pago con Split Payments 1:N o modalidad centralizada administrada por plataforma, registrando importes brutos, aranceles reales de Mercado Pago, comisiones y liquidaciones con comprobante.",
  },
  {
    q: "¿El personal de puerta puede ver datos financieros o validar tragos?",
    a: "No. Los permisos se aplican en el servidor y en la base de datos por boliche: el personal de puerta solo valida entradas y el personal de barra solo entrega consumiciones.",
  },
  {
    q: "¿Cómo sumo mi boliche o productora a PandaPay?",
    a: "Escribinos directo a contacto@paypanda.online con el nombre de tu local y ciudad para activar tu entorno multi-tenant y darte acceso al panel de dueño.",
  },
];

export function PandaPayLandingClient() {
  const [audience, setAudience] = useState<AudienceMode>("venues");
  const [activePass, setActivePass] = useState<PreviewPassTab>("vip");
  const [activeStep, setActiveStep] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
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

  const currentPass = PREVIEW_PASSES[activePass];

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#0B0A10] text-white">
      <DynamicNightBackdrop />

      {/* Spotlight ambiental interactivo que sigue el mouse en escritorio */}
      <div
        ref={cursorGlowRef}
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-0 z-0 hidden h-[520px] w-[520px] rounded-full opacity-55 transition-opacity duration-300 will-change-transform lg:block"
        style={{
          background:
            "radial-gradient(circle, rgba(255,107,43,0.16) 0%, rgba(124,58,237,0.12) 42%, transparent 72%)",
        }}
      />

      {/* Grilla nocturna sutil */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-[0.14]"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)",
          backgroundSize: "52px 52px",
          maskImage:
            "radial-gradient(ellipse 80% 60% at 50% 25%, black 25%, transparent 100%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 80% 60% at 50% 25%, black 25%, transparent 100%)",
        }}
      />

      {/* Navbar flotante Liquid Glass */}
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
              { label: "Beneficios", href: "#beneficios" },
              { label: "Cómo funciona", href: "#como-funciona" },
              { label: "Preguntas", href: "#faq" },
              { label: "Sumá tu boliche", href: "#contacto" },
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
              className="hidden rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:border-white/30 hover:bg-white/10 sm:inline-flex"
            >
              Pedir demo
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
        {/* HERO SECTION */}
        <section
          id="inicio"
          className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 pt-12 pb-14 sm:pt-16 lg:grid-cols-12 lg:gap-12"
        >
          <div className="space-y-6 lg:col-span-7">
            <div className="glass-pill inline-flex items-center gap-2.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-zinc-200 transition duration-300 hover:scale-[1.03] hover:border-[#FF8A3D]/50">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#FF6B2B] shadow-[0_0_12px_#FF6B2B]" />
              <span>Plataforma nocturna • Entradas, Barra y QR</span>
            </div>

            <h1 className="text-4xl leading-[1.05] font-black tracking-tight text-white sm:text-5xl lg:text-6xl">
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
              PandaPay conecta boliches y público nocturno en una sola app{" "}
              <strong className="text-white">Liquid Glass</strong>: comprá
              entradas y consumiciones con Mercado Pago, recibí un QR individual
              por cada unidad y validá en puerta o barra en menos de un segundo.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <MagneticLink
                href={APP_URL}
                className="btn-pandapay-primary inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-extrabold text-white shadow-[0_12px_35px_rgba(255,107,43,0.45)] hover:brightness-110"
              >
                <span>Ingresar a PandaPay</span>
                <span aria-hidden="true">→</span>
              </MagneticLink>

              <MagneticLink
                href="#contacto"
                strength={7}
                className="glass-card inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-bold text-white hover:border-[#A855F7]/50 hover:bg-white/10"
              >
                <span>Sumar mi boliche</span>
              </MagneticLink>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-4 sm:max-w-lg">
              {[
                { val: "1 = 1", label: "QR único por unidad" },
                { val: "3 díg.", label: "PIN exprés en barra" },
                { val: "< 1 seg", label: "Validación de acceso" },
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

          {/* Showcase interactivo 3D al hover */}
          <div className="lg:col-span-5">
            <InteractiveTiltCard
              maxTilt={9}
              glowColor={currentPass.accentGlow}
              className="p-5 sm:p-6"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-2xl border border-white/15 bg-black/40 p-1">
                      <Image
                        src="/brand/ficha-panda.png"
                        alt="Ficha PandaPay"
                        fill
                        sizes="44px"
                        className="object-contain transition-transform duration-500 group-hover:rotate-12 group-hover:scale-110"
                      />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white">
                        Simulador en vivo
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        Pasá el mouse y tocá cada modo
                      </p>
                    </div>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold tracking-wide ${currentPass.badgeTone}`}
                  >
                    {currentPass.badge}
                  </span>
                </div>

                {/* Selector interactivo */}
                <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-black/45 p-1">
                  {(
                    [
                      { id: "vip", label: "Entrada VIP" },
                      { id: "bar", label: "Barra PIN" },
                      { id: "validated", label: "Validado" },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActivePass(t.id)}
                      className={`cursor-pointer rounded-xl py-2 text-[11px] font-bold transition-all duration-200 ${
                        activePass === t.id
                          ? "bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] text-white shadow-md"
                          : "text-zinc-400 hover:bg-white/5 hover:text-white"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {/* Tarjeta interna interactiva */}
                <div className="rounded-2xl border border-white/12 bg-black/40 p-4 transition-all duration-300 group-hover:border-white/25">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <h2 className="text-base font-extrabold text-white">
                        {currentPass.title}
                      </h2>
                      <p className="text-xs text-zinc-300">
                        {currentPass.subtitle}
                      </p>
                    </div>
                    <div className="shrink-0 rounded-xl border border-[#F9D43A]/40 bg-[#F9D43A]/15 px-3 py-1.5 text-center">
                      <p className="font-mono text-xs font-black text-[#F9D43A]">
                        {currentPass.pin}
                      </p>
                    </div>
                  </div>

                  {/* Visualización QR estilizada que reacciona al hover */}
                  <div className="mt-4 flex items-center gap-4 rounded-2xl border border-white/10 bg-[#0B0A10]/90 p-3">
                    <div className="grid h-16 w-16 shrink-0 grid-cols-4 gap-1 rounded-xl bg-white p-2 transition-transform duration-300 group-hover:scale-105">
                      {[
                        1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1,
                      ].map((filled, idx) => (
                        <span
                          key={idx}
                          className={`rounded-[2px] ${
                            filled ? "bg-[#0B0A10]" : "bg-zinc-200"
                          }`}
                        />
                      ))}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-bold text-white">
                        {currentPass.statusLabel}
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        {currentPass.meta}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </InteractiveTiltCard>
          </div>
        </section>

        {/* MARQUEE INFINITO */}
        <section
          aria-label="Capacidades de PandaPay"
          className="landing-marquee-wrap overflow-hidden border-y border-white/10 bg-white/[0.025] py-3.5"
        >
          <div className="animate-landing-marquee gap-4 pr-4">
            {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
              <div
                key={`${item}-${idx}`}
                className="glass-pill inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold text-zinc-200 transition hover:border-[#FF8A3D]/60 hover:text-white"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#FF8A3D]" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </section>

        {/* BENEFICIOS REACTIVOS B2B / B2C */}
        <section id="beneficios" className="mx-auto max-w-6xl px-4 py-16">
          <div className="flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-end">
            <div className="space-y-2">
              <p className="text-xs font-bold tracking-widest text-[#FF8A3D] uppercase">
                Diseñado para la noche
              </p>
              <h2 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
                Una experiencia brutal para todos
              </h2>
            </div>

            <div className="inline-flex rounded-2xl border border-white/12 bg-black/45 p-1">
              <button
                type="button"
                onClick={() => setAudience("venues")}
                className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-bold transition-all duration-200 ${
                  audience === "venues"
                    ? "bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] text-white shadow"
                    : "text-zinc-300 hover:text-white"
                }`}
              >
                Para Boliches
              </button>
              <button
                type="button"
                onClick={() => setAudience("clients")}
                className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-bold transition-all duration-200 ${
                  audience === "clients"
                    ? "bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] text-white shadow"
                    : "text-zinc-300 hover:text-white"
                }`}
              >
                Para el Público
              </button>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {BENEFITS_BY_AUDIENCE[audience].map((card) => (
              <InteractiveTiltCard
                key={card.title}
                glowColor={card.glow}
                className="p-6"
              >
                <div className="flex h-full flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <span className="glass-pill inline-block rounded-full px-3 py-1 text-[10px] font-bold tracking-wide text-[#FF8A3D] uppercase transition-transform duration-300 group-hover:translate-x-1">
                      {card.tag}
                    </span>
                    <h3 className="text-lg font-extrabold text-white transition-colors group-hover:text-[#FF8A3D]">
                      {card.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-zinc-300 sm:text-sm">
                      {card.description}
                    </p>
                  </div>

                  <div className="h-0.5 w-10 rounded-full bg-gradient-to-r from-[#FF6B2B] to-[#A855F7] transition-all duration-300 group-hover:w-full" />
                </div>
              </InteractiveTiltCard>
            ))}
          </div>
        </section>

        {/* CÓMO FUNCIONA EN 3 PASOS */}
        <section id="como-funciona" className="mx-auto max-w-6xl px-4 py-12">
          <div className="space-y-2 text-center">
            <p className="text-xs font-bold tracking-widest text-[#A855F7] uppercase">
              Flujo sin fricción
            </p>
            <h2 className="text-3xl font-black text-white sm:text-4xl">
              Cómo funciona en 3 pasos
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
            {STEPS.map((step, index) => {
              const isSelected = activeStep === index;
              return (
                <div
                  key={step.num}
                  onMouseEnter={() => setActiveStep(index)}
                  onClick={() => setActiveStep(index)}
                  className="cursor-pointer"
                >
                  <InteractiveTiltCard
                    maxTilt={7}
                    glowColor={
                      isSelected
                        ? "rgba(255, 107, 43, 0.30)"
                        : "rgba(168, 85, 247, 0.18)"
                    }
                    className={`h-full p-6 ${
                      isSelected ? "border-[#FF6B2B]/55" : ""
                    }`}
                  >
                    <div className="space-y-3">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FF6B2B] to-[#7C3AED] font-mono text-sm font-black text-white shadow-[0_0_20px_rgba(255,107,43,0.4)] transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3">
                        {step.num}
                      </span>
                      <h3 className="text-base font-extrabold text-white">
                        {step.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-zinc-300 sm:text-sm">
                        {step.body}
                      </p>
                    </div>
                  </InteractiveTiltCard>
                </div>
              );
            })}
          </div>
        </section>

        {/* PREGUNTAS FRECUENTES */}
        <section id="faq" className="mx-auto max-w-4xl px-4 py-14">
          <div className="space-y-2 text-center">
            <p className="text-xs font-bold tracking-widest text-[#FF8A3D] uppercase">
              Preguntas frecuentes
            </p>
            <h2 className="text-3xl font-black text-white">
              Todo claro antes de arrancar
            </h2>
          </div>

          <div className="mt-7 space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="glass-card overflow-hidden rounded-2xl transition-all duration-200 hover:border-white/25"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left"
                  >
                    <span className="text-sm font-bold text-white">
                      {item.q}
                    </span>
                    <span
                      className={`shrink-0 font-mono text-lg font-bold text-[#FF8A3D] transition-transform duration-200 ${
                        isOpen ? "rotate-45" : "rotate-0"
                      }`}
                    >
                      +
                    </span>
                  </button>
                  {isOpen && (
                    <div className="border-t border-white/10 px-5 py-3.5 text-xs leading-relaxed text-zinc-300 sm:text-sm">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* CTA FINAL / CONTACTO BOLICHES */}
        <section id="contacto" className="mx-auto max-w-5xl px-4 pt-6 pb-16">
          <InteractiveTiltCard
            maxTilt={5}
            glowColor="rgba(168, 85, 247, 0.32)"
            className="p-7 sm:p-10"
          >
            <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
              <div className="max-w-xl space-y-3">
                <span className="glass-pill inline-block rounded-full px-3 py-1 text-[11px] font-bold text-[#F9D43A]">
                  Sumá tu boliche o probá la app
                </span>
                <h2 className="text-2xl font-black text-white sm:text-3xl">
                  ¿Listo para digitalizar tu noche con PandaPay?
                </h2>
                <p className="text-xs leading-relaxed text-zinc-300 sm:text-sm">
                  Escribinos para activar tu local con entorno multi-tenant,
                  Mercado Pago y QR individuales, o ingresá directo a la
                  plataforma web.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <MagneticLink
                  href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Quiero sumar mi boliche a PandaPay")}`}
                  className="btn-pandapay-primary inline-flex items-center gap-2 rounded-2xl px-5 py-3.5 text-xs font-extrabold text-white shadow-[0_10px_28px_rgba(255,107,43,0.45)] hover:brightness-110 sm:text-sm"
                >
                  <span>Escribir a {CONTACT_EMAIL}</span>
                </MagneticLink>

                <button
                  type="button"
                  onClick={copyContactEmail}
                  className="glass-pill cursor-pointer rounded-2xl px-4 py-3.5 text-xs font-bold text-white transition hover:bg-white/15"
                >
                  {copiedEmail ? "¡Email copiado!" : "Copiar email"}
                </button>

                <MagneticLink
                  href={APP_URL}
                  strength={7}
                  className="rounded-2xl border border-white/20 bg-white/[0.06] px-5 py-3.5 text-xs font-bold text-white hover:bg-white/15 sm:text-sm"
                >
                  Ir a la App →
                </MagneticLink>
              </div>
            </div>
          </InteractiveTiltCard>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/10 py-6 text-center text-xs text-zinc-400">
        <p>
          <strong className="text-white">PandaPay</strong> •{" "}
          <span className="text-[#FF8A3D]">paypanda.online</span> • Entradas,
          consumiciones y validación QR nocturna
        </p>
      </footer>
    </div>
  );
}
