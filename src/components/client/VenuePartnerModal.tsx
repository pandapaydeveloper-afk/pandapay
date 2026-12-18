"use client";

import { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";

const CONTACT_EMAIL = "contacto@paypanda.online";

/**
 * Enlace "¿Sos boliche?" con modal informativo de incorporación comercial.
 */
export function VenuePartnerModal() {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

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
        onClick={() => setOpen(true)}
        className="cursor-pointer text-xs font-medium text-zinc-400 underline decoration-white/25 underline-offset-4 transition hover:text-[#FF8A3D]"
      >
        ¿Sos boliche?
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="venue-partner-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-md sm:items-center"
        >
          <GlassCard accent="violet" className="w-full max-w-md space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <StatusBadge label="Para Boliches y Eventos" tone="orange" />
                <h2
                  id="venue-partner-title"
                  className="text-xl font-bold text-white"
                >
                  Sumá tu boliche a PandaPay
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

            <p className="text-sm leading-relaxed text-zinc-300">
              Digitalizá la venta de entradas, tandas de preventa y
              consumiciones en barra con cobros integrados mediante Mercado Pago
              y códigos QR individuales anti-duplicado para puerta y barra.
            </p>

            <div className="space-y-2 rounded-xl border border-white/10 bg-white/5 p-3.5 text-xs text-zinc-200">
              <p className="font-semibold text-white">
                ¿Cómo sumarte?
              </p>
              <p className="text-zinc-300">
                Escribinos con el nombre de tu establecimiento y ciudad para
                coordinar el alta y activar tu panel exclusivo:
              </p>
              <p className="pt-1 font-mono text-sm font-bold text-[#FF8A3D]">
                {CONTACT_EMAIL}
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <a
                href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Quiero sumar mi boliche a PandaPay")}`}
                className="btn-pandapay-primary flex-1 rounded-xl px-4 py-2.5 text-center text-xs font-bold text-white transition hover:opacity-95"
              >
                Escribir a {CONTACT_EMAIL}
              </a>
              <button
                type="button"
                onClick={copyEmail}
                className="glass-pill cursor-pointer rounded-xl px-3.5 py-2.5 text-xs font-semibold text-zinc-200 hover:bg-white/10"
              >
                {copied ? "Copiado" : "Copiar correo"}
              </button>
            </div>
          </GlassCard>
        </div>
      )}
    </>
  );
}
