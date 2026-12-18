"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { WalletQrPassItem } from "@/app/api/client/my-qrs/route";
import {
  QrPassDetailModal,
  QrPassItemList,
} from "@/components/client/QrPassListAndModal";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ConnectionBanner } from "@/components/ui/SystemStates";

type WalletFilter = "all" | "ticket" | "consumption";

export function MyQrWalletClient({
  buyerId,
  initialItems,
  initialTab,
}: {
  buyerId: string;
  initialItems: WalletQrPassItem[];
  initialTab?: "ticket" | "consumption";
}) {
  const storageKey = `pandapay:wallet:${buyerId}`;
  const [items, setItems] = useState<WalletQrPassItem[]>(initialItems);
  const [activeFilter, setActiveFilter] = useState<WalletFilter>(
    initialTab ?? "all",
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    setIsOnline(navigator.onLine);
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  // Guardar copia offline en el celular apenas se carga o actualiza la billetera
  useEffect(() => {
    if (initialItems.length > 0) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(initialItems));
      } catch {
        // Ignorar si almacenamiento local está lleno
      }
    } else if (!navigator.onLine) {
      try {
        const cached = localStorage.getItem(storageKey);
        if (cached) {
          setItems(JSON.parse(cached) as WalletQrPassItem[]);
        }
      } catch {
        // Ignorar error de lectura local
      }
    }
  }, [initialItems, storageKey]);

  const refreshFromServer = useCallback(async () => {
    try {
      const res = await fetch("/api/client/my-qrs");
      if (res.ok) {
        const data = (await res.json()) as { items?: WalletQrPassItem[] };
        if (data.items) {
          setItems(data.items);
          try {
            localStorage.setItem(storageKey, JSON.stringify(data.items));
          } catch {
            // Ignorar si almacenamiento local está lleno
          }
        }
      }
    } catch {
      // Mantiene caché offline en caso de baja señal
    }
  }, [storageKey]);

  const hasLiveConsumable = items.some(
    (i) =>
      i.passType === "consumption" &&
      (i.status === "active" || i.status === "preparing"),
  );

  // Refresco automático en barra para reflejar "Preparando" y "Entregado" al instante
  useEffect(() => {
    if (!hasLiveConsumable || !isOnline) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshFromServer();
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [hasLiveConsumable, isOnline, refreshFromServer]);

  const ticketsCount = items.filter((i) => i.passType === "ticket").length;
  const consumptionsCount = items.filter(
    (i) => i.passType === "consumption",
  ).length;
  const availableCount = items.filter(
    (i) => i.status === "active" || i.status === "preparing",
  ).length;

  const visibleItems = useMemo(() => {
    if (activeFilter === "all") return items;
    return items.filter((i) => i.passType === activeFilter);
  }, [items, activeFilter]);

  const groupedByVenue = useMemo(() => {
    const map = new Map<
      string,
      {
        venueId: string;
        venueName: string;
        venueSlug: string | null;
        available: number;
        items: WalletQrPassItem[];
      }
    >();

    for (const item of visibleItems) {
      let group = map.get(item.venueId);
      if (!group) {
        group = {
          venueId: item.venueId,
          venueName: item.venueName,
          venueSlug: item.venueSlug,
          available: 0,
          items: [],
        };
        map.set(item.venueId, group);
      }
      if (item.status === "active" || item.status === "preparing") {
        group.available += 1;
      }
      group.items.push(item);
    }

    return Array.from(map.values());
  }, [visibleItems]);

  const selectedItem = useMemo(
    () => items.find((i) => i.id === selectedId) ?? null,
    [items, selectedId],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl font-bold text-white">Mis QRs</h1>
          <StatusBadge
            label={`${availableCount} disponibles`}
            tone={availableCount > 0 ? "orange" : "neutral"}
          />
        </div>
        <div className="flex items-center gap-2">
          {!isOnline && <ConnectionBanner status="offline" />}
          <Link
            href="/mis-compras"
            className="glass-pill rounded-full px-3 py-1 text-xs font-semibold text-zinc-200 hover:bg-white/10"
          >
            Historial
          </Link>
          <button
            type="button"
            onClick={() => void refreshFromServer()}
            className="glass-pill cursor-pointer rounded-full px-3 py-1 text-xs font-semibold text-zinc-200 hover:bg-white/10"
          >
            Actualizar
          </button>
        </div>
      </div>

      {/* Filtros: Todos (agrupados por boliche), Entradas y Consumiciones */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-white/10 bg-white/5 p-1.5">
        {(
          [
            { id: "all", label: `Todos (${items.length})` },
            { id: "ticket", label: `Entradas (${ticketsCount})` },
            { id: "consumption", label: `Tragos (${consumptionsCount})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveFilter(tab.id)}
            className={`cursor-pointer rounded-xl py-2 text-xs font-bold transition sm:text-sm ${
              activeFilter === tab.id
                ? "bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] text-white"
                : "text-zinc-300"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {groupedByVenue.length === 0 ? (
        <GlassCard className="space-y-3 text-center">
          <p className="text-sm text-zinc-300">
            {activeFilter === "ticket"
              ? "Todavía no tenés entradas compradas."
              : activeFilter === "consumption"
                ? "Todavía no tenés consumiciones compradas."
                : "Todavía no tenés QRs comprados."}
          </p>
          <Link
            href="/explorar"
            className="btn-pandapay-primary inline-block rounded-xl px-4 py-2 text-xs font-bold text-white"
          >
            Explorar boliches
          </Link>
        </GlassCard>
      ) : (
        <div className="space-y-6">
          {groupedByVenue.map((group) => (
            <section key={group.venueId} className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-extrabold text-white">
                    {group.venueName}
                  </h2>
                  <StatusBadge
                    label={`${group.available} disp.`}
                    tone={group.available > 0 ? "success" : "neutral"}
                  />
                </div>
                {group.venueSlug && (
                  <Link
                    href={`/boliche/${group.venueSlug}`}
                    className="text-xs font-semibold text-[#FF8A3D] hover:underline"
                  >
                    Ir al boliche →
                  </Link>
                )}
              </div>

              <QrPassItemList
                items={group.items}
                onSelect={(item) => setSelectedId(item.id)}
              />
            </section>
          ))}
        </div>
      )}

      <QrPassDetailModal
        item={selectedItem}
        onClose={() => setSelectedId(null)}
      />
    </div>
  );
}
