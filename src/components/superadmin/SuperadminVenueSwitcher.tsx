"use client";

import Link from "next/link";
import { useState } from "react";
import { StatusBadge } from "@/components/ui/StatusBadge";

export interface SwitchableVenueItem {
  id: string;
  name: string;
  venue_code: string;
  status: string;
}

export function SuperadminVenueSwitcher({
  venues,
  activeVenueId,
}: {
  venues: SwitchableVenueItem[];
  activeVenueId: string;
}) {
  const [selectedId, setSelectedId] = useState(activeVenueId);
  const [switching, setSwitching] = useState(false);

  async function handleChange(nextVenueId: string) {
    setSelectedId(nextVenueId);
    setSwitching(true);
    try {
      const res = await fetch("/api/superadmin/enter-venue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ venueId: nextVenueId }),
      });
      if (res.ok) {
        // Recarga la ruta actual para reiniciar el estado cliente del nuevo boliche
        window.location.assign(window.location.pathname);
      }
    } finally {
      setSwitching(false);
    }
  }

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FF8A3D]/40 bg-gradient-to-r from-[#FF6B2B]/15 via-[#7C3AED]/15 to-[#0B0A10]/80 px-4 py-2.5 text-xs backdrop-blur-md">
      <div className="flex flex-wrap items-center gap-2.5">
        <StatusBadge label="Superadmin • Vista Dueño" tone="orange" />
        <span className="text-zinc-300">Gestionando:</span>
        <select
          value={selectedId}
          disabled={switching}
          aria-label="Cambiar boliche activo en vista dueño"
          onChange={(e) => void handleChange(e.target.value)}
          className="rounded-xl border border-white/20 bg-black/50 px-3 py-1.5 text-xs font-semibold text-white"
        >
          {venues.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name} ({v.venue_code})
              {v.status === "suspended" ? " — Suspendido" : ""}
            </option>
          ))}
        </select>
      </div>

      <Link
        href="/superadmin"
        className="glass-pill rounded-xl px-3 py-1.5 font-semibold text-[#C4B5FD] hover:bg-white/10"
      >
        ← Consola Superadmin
      </Link>
    </div>
  );
}
