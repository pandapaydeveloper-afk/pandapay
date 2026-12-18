"use client";

import Link from "next/link";
import { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";

const CONTACT_EMAIL = "contacto@paypanda.online";

/**
 * Acceso unificado al pie de la pantalla principal: "¿Sos staff o boliche?"
 * - Staff: deriva directamente al inicio de sesión operativo (/staff/login).
 * - Boliche: prepara el contacto comercial por correo a contacto@paypanda.online.
 */
export function StaffOrVenueModal() {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"choice" | "venue">("choice");
  const [copied, setCopied] = useState(false);

  function openModal() {
    setView("choice");
    setCopied(false);
    setOpen(true);
  }

  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        className="cursor-pointer text-xs font-medium text-zinc-400 underline decoration-white/25 underline-offset-4 transition hover:text-[#FF8A3D]"
      >
        ¿Sos staff o boliche?
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="staff-venue-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-md sm:items-center"
        >
          <GlassCard accent="violet" className="w-full max-w-md space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <StatusBadge
                  label={view === "choice" ? "Elegí tu perfil" : "Para Boliches"}
                  tone="orange"
                />
                <h2 id="staff-venue-title" className="text-xl font-bold text-white">
                  {view === "choice"
                    ? "¿Sos staff o boliche?"
                    : "Sumá tu boliche a PandaPay"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="cursor-pointer rounded-lg px-2 py-1 text-xs text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                Cerrar
              </button>
            </div>

            {view === "choice" ? (
              <div className="space-y-3">
                <Link
                  href="/staff/login"
                  className="glass-card block w-full rounded-2xl border border-[#FF6B2B]/35 p-4 text-left transition hover:bg-white/10"
                >
                  <p className="text-sm font-bold text-white">
                    Soy parte del staff
                  </p>
                  <p className="mt-1 text-xs text-zinc-300">
                    Ingresá con el código de tu boliche, usuario y contraseña
                    para validar entradas en puerta o consumiciones en barra.
                  </p>
                </Link>

                <button
                  type="button"
                  onClick={() => setView("venue")}
                  className="glass-card w-full cursor-pointer rounded-2xl border border-[#7C3AED]/40 p-4 text-left transition hover:bg-white/10"
                >
                  <p className="text-sm font-bold text-white">
                    Soy un boliche o productora
                  </p>
                  <p className="mt-1 text-xs text-zinc-300">
                    Quiero sumar mi establecimiento a PandaPay y empezar a
                    vender entradas y barra digitalmente.
                  </p>
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-sm leading-relaxed text-zinc-300">
                  Digitalizá la venta de entradas, tandas de preventa y barra
                  con cobros mediante Mercado Pago y QR individuales anti-duplicado.
                </p>

                <div className="space-y-1.5 rounded-xl border border-white/10 bg-white/5 p-3.5 text-xs">
                  <p className="font-semibold text-white">
                    Escribinos con el nombre de tu boliche y ciudad:
                  </p>
                  <p className="font-mono text-sm font-bold text-[#FF8A3D]">
                    {CONTACT_EMAIL}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <a
                    href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Quiero sumar mi boliche a PandaPay")}&body=${encodeURIComponent("Hola equipo PandaPay,\n\nNombre del boliche:\nCiudad:\nTeléfono de contacto:\n\nQueremos sumarnos a la plataforma.")}`}
                    className="btn-pandapay-primary flex-1 rounded-xl px-4 py-2.5 text-center text-xs font-bold text-white transition hover:opacity-95"
                  >
                    Preparar correo ahora
                  </a>
                  <button
                    type="button"
                    onClick={copyEmail}
                    className="glass-pill cursor-pointer rounded-xl px-3.5 py-2.5 text-xs font-semibold text-zinc-200 hover:bg-white/10"
                  >
                    {copied ? "Copiado" : "Copiar correo"}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setView("choice")}
                  className="cursor-pointer text-xs text-zinc-400 hover:text-white"
                >
                  ← Volver
                </button>
              </div>
            )}
          </GlassCard>
        </div>
      )}
    </>
  );
}
