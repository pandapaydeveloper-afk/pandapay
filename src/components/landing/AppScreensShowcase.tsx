"use client";

import Image from "next/image";
import { useState } from "react";
import { InteractiveTiltCard } from "@/components/landing/InteractiveTiltCard";

type HeroScreenId = "explore" | "venue" | "wallet";

const HERO_SCREENS: Record<
  HeroScreenId,
  { label: string; route: string; accentGlow: string }
> = {
  explore: {
    label: "Explorar",
    route: "/explorar",
    accentGlow: "rgba(255, 107, 43, 0.32)",
  },
  venue: {
    label: "Boliche",
    route: "/boliche/amatis",
    accentGlow: "rgba(168, 85, 247, 0.34)",
  },
  wallet: {
    label: "Mis QRs",
    route: "/mis-qr",
    accentGlow: "rgba(249, 212, 58, 0.24)",
  },
};

function MiniQrMatrix() {
  return (
    <div className="grid h-14 w-14 shrink-0 grid-cols-5 gap-0.5 rounded-lg bg-white p-1.5 shadow">
      {[
        1, 1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1, 1,
        1,
      ].map((cell, idx) => (
        <span
          key={idx}
          className={`rounded-[1px] ${cell ? "bg-[#0B0A10]" : "bg-zinc-200"}`}
        />
      ))}
    </div>
  );
}

/**
 * Vista previa interactiva del teléfono cliente en el Hero (reemplaza al simulador genérico).
 */
export function HeroAppScreensPhone() {
  const [activeScreen, setActiveScreen] = useState<HeroScreenId>("explore");
  const meta = HERO_SCREENS[activeScreen];

  return (
    <InteractiveTiltCard
      maxTilt={9}
      glowColor={meta.accentGlow}
      className="p-4 sm:p-5"
    >
      <div className="space-y-3.5">
        {/* Barra superior de navegador/app */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-300/80" />
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
            </div>
            <span className="rounded-lg border border-white/10 bg-black/50 px-2.5 py-0.5 font-mono text-[10px] text-zinc-300">
              app.pandapay{meta.route}
            </span>
          </div>
          <span className="rounded-full border border-[#FF8A3D]/40 bg-[#FF6B2B]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#FF8A3D]">
            App Cliente
          </span>
        </div>

        {/* Selector de pantallas reales del cliente */}
        <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-black/50 p-1">
          {(["explore", "venue", "wallet"] as const).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveScreen(id)}
              className={`cursor-pointer rounded-xl py-1.5 text-[11px] font-bold transition-all duration-200 ${
                activeScreen === id
                  ? "bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] text-white shadow"
                  : "text-zinc-400 hover:bg-white/5 hover:text-white"
              }`}
            >
              {HERO_SCREENS[id].label}
            </button>
          ))}
        </div>

        {/* Marco interno de pantalla móvil real */}
        <div className="min-h-[268px] rounded-2xl border border-white/15 bg-[#0B0A10]/95 p-3.5 shadow-inner transition-all duration-300 group-hover:border-white/25">
          {activeScreen === "explore" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-white">
                  Explorar boliches
                </span>
                <span className="rounded-full bg-[#FF6B2B]/20 px-2 py-0.5 text-[10px] font-bold text-[#FF8A3D]">
                  Mis QRs (3)
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-white/[0.05] p-1 text-center text-[10px] font-bold">
                <span className="rounded-lg bg-white/10 py-1 text-white">
                  Boliches
                </span>
                <span className="rounded-lg bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] py-1 text-white">
                  Mapa en vivo
                </span>
              </div>

              <div className="relative flex h-24 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-[#19152B] via-[#100D1B] to-[#0B0A10]">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-[#A855F7]/60 bg-[#7C3AED]/85 px-3 py-1 text-[10px] font-bold text-white shadow-[0_0_18px_rgba(168,85,247,0.65)] transition-transform duration-300 group-hover:scale-110">
                  <span className="h-2 w-2 rounded-full bg-[#F9D43A]" />
                  Amatis Club • 450 m
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
                <div>
                  <p className="text-xs font-bold text-white">Amatis Club</p>
                  <p className="text-[10px] text-emerald-300">
                    Abierto ahora • 01:00–05:30
                  </p>
                </div>
                <span className="rounded-lg bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] px-2.5 py-1 text-[10px] font-bold text-white">
                  Entrar →
                </span>
              </div>
            </div>
          )}

          {activeScreen === "venue" && (
            <div className="space-y-2.5">
              <div className="relative overflow-hidden rounded-xl border border-white/15 bg-gradient-to-r from-[#7C3AED]/30 via-[#12101B] to-[#FF6B2B]/25 p-3">
                <div className="flex items-center gap-2.5">
                  <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-xl border border-white/20 bg-black/50">
                    <Image
                      src="/brand/logo-app-icon.png"
                      alt="Logo local"
                      fill
                      sizes="36px"
                      className="object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold text-white">
                      Amatis Nocturno
                    </p>
                    <p className="text-[10px] text-zinc-300">
                      Galería • Redes • Horarios fijos
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between rounded-xl border border-[#A855F7]/30 bg-[#7C3AED]/10 px-3 py-2">
                  <div>
                    <p className="text-[11px] font-bold text-white">
                      Entrada VIP • Tanda 1
                    </p>
                    <p className="text-[10px] text-zinc-300">
                      Quedan 14 cupos • QR 30m antes
                    </p>
                  </div>
                  <span className="text-xs font-black text-[#E9D5FF]">
                    $12.000
                  </span>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-[#FF6B2B]/35 bg-[#FF6B2B]/10 px-3 py-2">
                  <div>
                    <p className="text-[11px] font-bold text-white">
                      Combo Barra • -20% OFF
                    </p>
                    <p className="text-[10px] text-zinc-300">
                      Retirás sin fila con PIN 3 dígitos
                    </p>
                  </div>
                  <span className="text-xs font-black text-[#FF8A3D]">
                    $6.400
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] py-2 text-center text-[11px] font-extrabold text-white">
                Pagar con Mercado Pago
              </div>
            </div>
          )}

          {activeScreen === "wallet" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-white">
                  Mis QRs — Amatis Club
                </span>
                <span className="rounded-full border border-amber-400/40 bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                  Preparando
                </span>
              </div>

              <div className="flex items-center gap-3 rounded-xl border border-white/15 bg-white/[0.04] p-2.5">
                <MiniQrMatrix />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="truncate text-xs font-extrabold text-white">
                    2x Fernet Branca Grande
                  </p>
                  <p className="text-[10px] text-zinc-300">
                    Presentá tu QR + PIN en barra
                  </p>
                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#F9D43A]/45 bg-[#F9D43A]/15 px-2 py-0.5">
                    <span className="text-[10px] text-zinc-200">PIN:</span>
                    <span className="font-mono text-xs font-black text-[#F9D43A]">
                      482
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#141022] px-3 py-2">
                <div className="relative h-10 w-10 shrink-0 transition-transform duration-500 group-hover:scale-110 group-hover:rotate-6">
                  <Image
                    src="/brand/ficha-panda-bartender.png"
                    alt="Panda Bartender preparando tu trago"
                    fill
                    sizes="40px"
                    className="object-contain"
                  />
                </div>
                <p className="text-[11px] leading-snug text-zinc-200">
                  <strong className="text-[#FF8A3D]">Panda Bartender:</strong>{" "}
                  el bartender está preparando tu trago.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </InteractiveTiltCard>
  );
}

type VenueHeroTab = "admin" | "door" | "bar";

/**
 * Vista previa interactiva de Panel Administrador y Staff (Puerta/Barra) para la vista Boliches.
 */
export function HeroAdminStaffScreen() {
  const [tab, setTab] = useState<VenueHeroTab>("admin");

  return (
    <InteractiveTiltCard
      maxTilt={9}
      glowColor="rgba(168, 85, 247, 0.34)"
      className="p-4 sm:p-5"
    >
      <div className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-300/80" />
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
            </div>
            <span className="rounded-lg border border-white/10 bg-black/50 px-2.5 py-0.5 font-mono text-[10px] text-zinc-300">
              {tab === "admin"
                ? "/admin/finanzas"
                : tab === "door"
                  ? "/staff/door"
                  : "/staff/bar"}
            </span>
          </div>
          <span className="rounded-full border border-[#A855F7]/45 bg-[#7C3AED]/20 px-2.5 py-0.5 text-[10px] font-bold text-[#E9D5FF]">
            Boliches & Staff
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-black/50 p-1">
          {(
            [
              { id: "admin", label: "Panel Admin" },
              { id: "door", label: "Staff Puerta" },
              { id: "bar", label: "Staff Barra" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`cursor-pointer rounded-xl py-1.5 text-[11px] font-bold transition-all duration-200 ${
                tab === item.id
                  ? "bg-gradient-to-r from-[#7C3AED] to-[#FF6B2B] text-white shadow"
                  : "text-zinc-400 hover:bg-white/5 hover:text-white"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="min-h-[268px] rounded-2xl border border-white/15 bg-[#0B0A10]/95 p-3.5 shadow-inner">
          {tab === "admin" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-white">
                  Resumen del Boliche
                </span>
                <span className="rounded-full border border-[#F9D43A]/40 bg-[#F9D43A]/15 px-2 py-0.5 text-[10px] font-bold text-[#F9D43A]">
                  25 días gratis
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2">
                  <p className="text-[9px] text-zinc-400">Bruto</p>
                  <p className="text-xs font-black text-white">$2.48M</p>
                </div>
                <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-2">
                  <p className="text-[9px] text-emerald-200">Neto</p>
                  <p className="text-xs font-black text-emerald-300">$2.31M</p>
                </div>
                <div className="rounded-xl border border-[#FF6B2B]/30 bg-[#FF6B2B]/10 p-2">
                  <p className="text-[9px] text-[#FF8A3D]">Cobro</p>
                  <p className="text-[11px] font-extrabold text-white">
                    Split 1:N
                  </p>
                </div>
              </div>
              <div className="space-y-1.5 rounded-xl border border-white/10 bg-white/[0.03] p-2.5 text-[10px] text-zinc-300">
                <p className="font-bold text-white">
                  Auditoría en vivo + Dar Free
                </p>
                <p>
                  Ingresos/salidas de staff, consumo por persona, eventos e
                  ítems trazados en tiempo real.
                </p>
              </div>
            </div>
          )}

          {tab === "door" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-white">
                  Puerta — Solo Entradas
                </span>
                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  Pantalla completa
                </span>
              </div>
              <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 p-3">
                <p className="text-xs font-extrabold text-emerald-200">
                  ENTRADA VÁLIDA — INGRESO AUTORIZADO
                </p>
                <p className="mt-1 text-xs text-white">
                  Sofía M. • Entrada VIP (1 de 2)
                </p>
              </div>
              <p className="text-[11px] text-zinc-300">
                Sin saltos de zoom al enfocar, anti doble uso y registro de
                horario de ingreso/egreso del personal.
              </p>
            </div>
          )}

          {tab === "bar" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-white">
                  Barra — Liberación Doble
                </span>
                <span className="rounded-lg border border-[#F9D43A]/45 bg-[#F9D43A]/15 px-2 py-0.5 font-mono text-xs font-black text-[#F9D43A]">
                  PIN 482
                </span>
              </div>
              <div className="rounded-xl border border-white/15 bg-white/[0.04] p-3">
                <p className="text-xs font-bold text-white">
                  Lucas R. • 2x Fernet Branca
                </p>
                <p className="mt-1 text-[10px] text-zinc-300">
                  Confirmá al entregar o cancelá sin anular el QR del cliente.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-center text-[11px] font-bold">
                <span className="rounded-xl bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] py-2 text-white">
                  Confirmar entrega
                </span>
                <span className="rounded-xl border border-white/15 bg-white/5 py-2 text-zinc-300">
                  Cancelar entrega
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </InteractiveTiltCard>
  );
}

/**
 * Sección dedicada que separa claramente las pantallas del Lado Cliente
 * y las pantallas de Administrador y Staff (Puerta + Barra).
 */
export function PlatformScreensSection() {
  const [adminStaffView, setAdminStaffView] = useState<
    "all" | "admin" | "staff"
  >("all");

  return (
    <section id="pantallas" className="mx-auto max-w-6xl space-y-14 px-4 py-16">
      <div className="space-y-2 text-center">
        <p className="text-xs font-bold tracking-widest text-[#FF8A3D] uppercase">
          Pantallas reales de la plataforma
        </p>
        <h2 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
          Diseñada para cada rol de la noche
        </h2>
        <p className="mx-auto max-w-2xl text-xs leading-relaxed text-zinc-300 sm:text-sm">
          Una app rápida para quien sale a disfrutar, y un centro de control
          separado para dueños, encargados, puerta y barra.
        </p>
      </div>

      {/* BLOQUE 1: LADO DEL CLIENTE */}
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#FF6B2B] shadow-[0_0_12px_#FF6B2B]" />
            <h3 className="text-xl font-black text-white">
              Lado del Cliente — App para el Público
            </h3>
          </div>
          <span className="glass-pill rounded-full px-3 py-1 text-[11px] font-semibold text-[#FF8A3D]">
            Celular • iOS, Android & Web
          </span>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {/* Pantalla Cliente 1: Inicio & Ficha 3D */}
          <InteractiveTiltCard
            maxTilt={8}
            glowColor="rgba(255, 107, 43, 0.28)"
            className="p-5"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-white/10 px-2.5 py-0.5 font-mono text-[10px] text-zinc-300">
                  1. / (Inicio)
                </span>
                <span className="text-[10px] font-bold text-[#FF8A3D]">
                  Acceso OAuth
                </span>
              </div>

              <div className="flex flex-col items-center space-y-3 rounded-2xl border border-white/12 bg-[#0B0A10]/95 p-4 text-center">
                <div className="relative h-20 w-20 transition-transform duration-500 group-hover:scale-110 group-hover:rotate-12">
                  <Image
                    src="/brand/ficha-panda.png"
                    alt="Ficha interactiva PandaPay"
                    fill
                    sizes="80px"
                    className="object-contain"
                  />
                </div>
                <p className="text-xs font-black tracking-[0.2em] uppercase">
                  <span className="text-white">Panda</span>
                  <span className="text-[#FF8A3D]">Pay</span>
                </p>
                <div className="w-full space-y-1.5">
                  <div className="rounded-xl bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] py-1.5 text-[10px] font-bold text-white">
                    Crear usuario
                  </div>
                  <div className="rounded-xl border border-white/15 bg-white/[0.06] py-1.5 text-[10px] font-semibold text-white">
                    Ya sos usuario
                  </div>
                  <p className="pt-0.5 text-[9px] text-zinc-400">
                    Google • Apple • Facebook
                  </p>
                </div>
              </div>

              <div>
                <h4 className="text-sm font-extrabold text-white">
                  Ingreso instantáneo
                </h4>
                <p className="mt-1 text-xs text-zinc-300">
                  Ficha 3D con giroscopio, registro con validación de DNI/edad y
                  acceso rápido sin formularios largos.
                </p>
              </div>
            </div>
          </InteractiveTiltCard>

          {/* Pantalla Cliente 2: Explorar y Perfil del Boliche */}
          <InteractiveTiltCard
            maxTilt={8}
            glowColor="rgba(168, 85, 247, 0.28)"
            className="p-5"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-white/10 px-2.5 py-0.5 font-mono text-[10px] text-zinc-300">
                  2. /explorar & /boliche
                </span>
                <span className="text-[10px] font-bold text-[#A855F7]">
                  Mapa + Carta
                </span>
              </div>

              <div className="space-y-2.5 rounded-2xl border border-white/12 bg-[#0B0A10]/95 p-4">
                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5">
                  <span className="text-[10px] font-bold text-white">
                    Boliches cerca (GPS)
                  </span>
                  <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                    Mapa
                  </span>
                </div>
                <div className="rounded-xl border border-[#A855F7]/30 bg-[#7C3AED]/10 p-2.5">
                  <p className="text-[11px] font-extrabold text-white">
                    Entradas Generales & VIP
                  </p>
                  <p className="text-[10px] text-zinc-300">
                    Preventas por tanda con cupo real
                  </p>
                </div>
                <div className="rounded-xl border border-[#FF6B2B]/35 bg-[#FF6B2B]/10 p-2.5">
                  <p className="text-[11px] font-extrabold text-white">
                    Tragos y Combos -20% OFF
                  </p>
                  <p className="text-[10px] text-zinc-300">
                    Pagás todo junto vía Mercado Pago
                  </p>
                </div>
              </div>

              <div>
                <h4 className="text-sm font-extrabold text-white">
                  Descubrimiento y compra
                </h4>
                <p className="mt-1 text-xs text-zinc-300">
                  Galería de fotos, horarios fijos, redes sociales del local y
                  carrito combinado de entradas + barra.
                </p>
              </div>
            </div>
          </InteractiveTiltCard>

          {/* Pantalla Cliente 3: Mis QRs + Panda Bartender */}
          <InteractiveTiltCard
            maxTilt={8}
            glowColor="rgba(249, 212, 58, 0.24)"
            className="p-5"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-white/10 px-2.5 py-0.5 font-mono text-[10px] text-zinc-300">
                  3. /mis-qr
                </span>
                <span className="text-[10px] font-bold text-[#F9D43A]">
                  QR + PIN 3 dígitos
                </span>
              </div>

              <div className="space-y-2.5 rounded-2xl border border-white/12 bg-[#0B0A10]/95 p-4">
                <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                  <MiniQrMatrix />
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-extrabold text-white">
                      1x Gin Tonic Premium
                    </p>
                    <p className="font-mono text-xs font-black text-[#F9D43A]">
                      PIN 739
                    </p>
                    <p className="text-[9px] text-emerald-300">
                      Disponible offline (PWA)
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 rounded-xl border border-amber-400/25 bg-amber-400/10 p-2">
                  <div className="relative h-8 w-8 shrink-0">
                    <Image
                      src="/brand/ficha-panda-bartender.png"
                      alt="Bartender preparando"
                      fill
                      sizes="32px"
                      className="object-contain"
                    />
                  </div>
                  <p className="text-[10px] font-semibold text-amber-100">
                    Listo para retirar en barra sin hacer fila
                  </p>
                </div>
              </div>

              <div>
                <h4 className="text-sm font-extrabold text-white">
                  Billetera individual
                </h4>
                <p className="mt-1 text-xs text-zinc-300">
                  Cada entrada o trago genera su propio QR agrupado por boliche,
                  con desbloqueo 30 min antes.
                </p>
              </div>
            </div>
          </InteractiveTiltCard>
        </div>
      </div>

      {/* BLOQUE 2: ADMINISTRADOR Y STAFF */}
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#A855F7] shadow-[0_0_12px_#A855F7]" />
            <h3 className="text-xl font-black text-white">
              Panel Administrador & App de Staff
            </h3>
          </div>

          <div className="inline-flex rounded-xl border border-white/12 bg-black/50 p-1">
            {(
              [
                { id: "all", label: "Ver ambos" },
                { id: "admin", label: "Administrador" },
                { id: "staff", label: "Staff Puerta / Barra" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAdminStaffView(opt.id)}
                className={`cursor-pointer rounded-lg px-3 py-1 text-[11px] font-bold transition ${
                  adminStaffView === opt.id
                    ? "bg-gradient-to-r from-[#7C3AED] to-[#FF6B2B] text-white"
                    : "text-zinc-300 hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* PANEL ADMINISTRADOR / DUEÑO */}
          {adminStaffView !== "staff" && (
            <InteractiveTiltCard
              maxTilt={6}
              glowColor="rgba(168, 85, 247, 0.28)"
              className={`p-5 ${
                adminStaffView === "admin" ? "lg:col-span-12" : "lg:col-span-6"
              }`}
            >
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-lg border border-[#A855F7]/40 bg-[#7C3AED]/20 px-2.5 py-0.5 text-[10px] font-bold text-[#E9D5FF]">
                    ADMINISTRADOR / DUEÑO
                  </span>
                  <span className="font-mono text-[10px] text-zinc-400">
                    /admin • /admin/finanzas • /admin/boliche
                  </span>
                </div>

                {/* Mockup realista del dashboard web del dueño */}
                <div className="space-y-3 rounded-2xl border border-white/12 bg-[#0B0A10]/95 p-4">
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                      <p className="text-[9px] text-zinc-400 uppercase">
                        Bruto noche
                      </p>
                      <p className="text-sm font-black text-white">$2.48M</p>
                    </div>
                    <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-2.5">
                      <p className="text-[9px] text-emerald-200 uppercase">
                        Neto boliche
                      </p>
                      <p className="text-sm font-black text-emerald-300">
                        $2.31M
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#FF6B2B]/30 bg-[#FF6B2B]/10 p-2.5">
                      <p className="text-[9px] text-[#FF8A3D] uppercase">
                        Modalidad MP
                      </p>
                      <p className="text-xs font-extrabold text-white">
                        Split 1:N
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[10px]">
                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                      <p className="font-bold text-white">
                        Cupos & Tandas Preventa
                      </p>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                        <div className="h-full w-4/5 rounded-full bg-gradient-to-r from-[#FF6B2B] to-[#A855F7]" />
                      </div>
                      <p className="mt-1 text-zinc-400">
                        VIP 80% vendido • General activo
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                      <p className="font-bold text-white">
                        Carrusel, Horarios & Equipo
                      </p>
                      <p className="mt-1 text-zinc-400">
                        Marca de agua automática en fotos + roles aislados
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="text-base font-extrabold text-white">
                    Control financiero, catálogo y personal
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                    Editá tu perfil, carrusel, horarios de apertura, tandas
                    preventa y revisá liquidaciones reales de Mercado Pago con
                    trazabilidad y auditoría por boliche.
                  </p>
                </div>
              </div>
            </InteractiveTiltCard>
          )}

          {/* PANTALLAS DE STAFF: PUERTA Y BARRA */}
          {adminStaffView !== "admin" && (
            <div
              className={`grid grid-cols-1 gap-5 sm:grid-cols-2 ${
                adminStaffView === "staff" ? "lg:col-span-12" : "lg:col-span-6"
              }`}
            >
              {/* Staff de Puerta */}
              <InteractiveTiltCard
                maxTilt={8}
                glowColor="rgba(16, 185, 129, 0.24)"
                className="p-5"
              >
                <div className="flex h-full flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-200">
                        STAFF PUERTA
                      </span>
                      <span className="font-mono text-[10px] text-zinc-400">
                        /staff/door
                      </span>
                    </div>

                    <div className="space-y-2.5 rounded-2xl border border-white/12 bg-[#0B0A10]/95 p-3.5">
                      <div className="flex items-center justify-between rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-2">
                        <div>
                          <p className="text-[11px] font-extrabold text-emerald-200">
                            ENTRADA VÁLIDA
                          </p>
                          <p className="text-[10px] text-white">
                            Sofía M. • Sector VIP
                          </p>
                        </div>
                        <span className="font-mono text-sm font-black text-emerald-300">
                          OK
                        </span>
                      </div>
                      <p className="text-[10px] text-zinc-400">
                        Solo escanea entradas. Bloqueado para consumiciones y
                        finanzas.
                      </p>
                    </div>
                  </div>

                  <div>
                    <h4 className="text-sm font-extrabold text-white">
                      Escáner de acceso veloz
                    </h4>
                    <p className="mt-1 text-xs text-zinc-300">
                      Validación atómica anti doble ingreso, pensada para
                      celular en puerta con poca luz.
                    </p>
                  </div>
                </div>
              </InteractiveTiltCard>

              {/* Staff de Barra */}
              <InteractiveTiltCard
                maxTilt={8}
                glowColor="rgba(255, 107, 43, 0.28)"
                className="p-5"
              >
                <div className="flex h-full flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="rounded-lg border border-[#FF6B2B]/45 bg-[#FF6B2B]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#FF8A3D]">
                        STAFF BARRA
                      </span>
                      <span className="font-mono text-[10px] text-zinc-400">
                        /staff/bar
                      </span>
                    </div>

                    <div className="space-y-2 rounded-2xl border border-white/12 bg-[#0B0A10]/95 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[11px] font-extrabold text-white">
                            Lucas R. • 2x Fernet
                          </p>
                          <p className="text-[10px] text-zinc-400">
                            Verificá PIN del cliente
                          </p>
                        </div>
                        <span className="shrink-0 rounded-lg border border-[#F9D43A]/45 bg-[#F9D43A]/15 px-2 py-0.5 font-mono text-xs font-black text-[#F9D43A]">
                          482
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 pt-1">
                        <span className="rounded-lg bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] py-1.5 text-center text-[10px] font-bold text-white">
                          Confirmar
                        </span>
                        <span className="rounded-lg border border-white/15 bg-white/5 py-1.5 text-center text-[10px] font-semibold text-zinc-300">
                          Cancelar
                        </span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <h4 className="text-sm font-extrabold text-white">
                      Barra con liberación doble
                    </h4>
                    <p className="mt-1 text-xs text-zinc-300">
                      El QR se consume recién al entregar el trago; si se
                      cancela, el pase vuelve al cliente intacto.
                    </p>
                  </div>
                </div>
              </InteractiveTiltCard>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
