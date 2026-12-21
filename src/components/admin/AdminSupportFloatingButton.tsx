"use client";

import Image from "next/image";
import { useState } from "react";
import { SupportAiChat } from "@/components/support/SupportAiChat";

/**
 * Botón flotante de soporte técnico con PANDA IA exclusivo para el Panel de Administradores.
 */
export function AdminSupportFloatingButton({
  adminName,
  venueName,
}: {
  adminName?: string | null;
  venueName?: string | null;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="fixed right-4 bottom-4 z-40 sm:right-6 sm:bottom-6">
      {open && (
        <div
          role="dialog"
          aria-label="Asistente PANDA para administradores"
          className="glass-card mb-3 w-[calc(100vw-2rem)] max-w-md rounded-3xl border border-white/20 bg-[#0B0A10]/95 p-4 shadow-[0_24px_60px_rgba(0,0,0,0.85)] backdrop-blur-2xl"
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-bold tracking-wide text-[#FF8A3D] uppercase">
              Asistente Admin
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Cerrar asistente PANDA"
              className="glass-pill cursor-pointer rounded-xl px-2.5 py-1 text-xs font-semibold text-zinc-300 hover:text-white"
            >
              ✕
            </button>
          </div>
          <SupportAiChat
            audience="admin"
            personName={adminName}
            venueName={venueName}
            compact
          />
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-label="Abrir asistente PANDA"
          className="btn-pandapay-primary group inline-flex cursor-pointer items-center gap-2.5 rounded-full border border-white/25 px-4 py-2.5 text-xs font-extrabold text-white shadow-[0_12px_35px_rgba(255,107,43,0.48)] transition hover:scale-105"
        >
          <span className="relative h-7 w-7 overflow-hidden rounded-full border border-white/25 bg-black/40">
            <Image
              src="/brand/panda-soporte.png"
              alt="PANDA"
              fill
              sizes="28px"
              className="object-cover"
            />
          </span>
          <span className="tracking-wide">PANDA</span>
          <span className="rounded-full bg-black/35 px-2 py-0.5 text-[10px] font-bold text-[#F9D43A]">
            Asistente
          </span>
        </button>
      </div>
    </div>
  );
}
