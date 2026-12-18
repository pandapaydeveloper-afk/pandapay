"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ConnectionBanner } from "@/components/ui/SystemStates";
import type { WalletQrPassItem } from "@/app/api/client/my-qrs/route";

export function MyQrWalletClient({
  buyerId,
  initialItems,
}: {
  buyerId: string;
  initialItems: WalletQrPassItem[];
}) {
  const storageKey = `pandapay:wallet:${buyerId}`;
  const [items, setItems] = useState<WalletQrPassItem[]>(initialItems);
  const [activeTab, setActiveTab] = useState<"ticket" | "consumption">("ticket");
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

  async function refreshFromServer() {
    try {
      const res = await fetch("/api/client/my-qrs");
      if (res.ok) {
        const data = (await res.json()) as { items?: WalletQrPassItem[] };
        if (data.items) {
          setItems(data.items);
          localStorage.setItem(storageKey, JSON.stringify(data.items));
        }
      }
    } catch {
      // Mantiene caché offline en caso de baja señal
    }
  }

  const tickets = items.filter((i) => i.passType === "ticket");
  const consumptions = items.filter((i) => i.passType === "consumption");
  const visible = activeTab === "ticket" ? tickets : consumptions;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-white">Mis QR</h1>
        <div className="flex items-center gap-2">
          <ConnectionBanner status={isOnline ? "online" : "offline"} />
          <button
            type="button"
            onClick={refreshFromServer}
            className="glass-pill cursor-pointer rounded-full px-3 py-1 text-xs font-semibold text-zinc-200 hover:bg-white/10"
          >
            Actualizar
          </button>
        </div>
      </div>

      {/* Pestañas claramente separadas: Mis Entradas y Mis Consumiciones */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-white/5 p-1.5">
        <button
          type="button"
          onClick={() => setActiveTab("ticket")}
          className={`cursor-pointer rounded-xl py-2.5 text-sm font-bold transition ${
            activeTab === "ticket"
              ? "bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] text-white"
              : "text-zinc-300"
          }`}
        >
          Entradas ({tickets.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("consumption")}
          className={`cursor-pointer rounded-xl py-2.5 text-sm font-bold transition ${
            activeTab === "consumption"
              ? "bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] text-white"
              : "text-zinc-300"
          }`}
        >
          Consumiciones ({consumptions.length})
        </button>
      </div>

      {visible.length === 0 ? (
        <GlassCard className="space-y-3 text-center">
          <p className="text-sm text-zinc-300">
            {activeTab === "ticket"
              ? "Todavía no tenés entradas compradas."
              : "Todavía no tenés consumiciones compradas."}
          </p>
          <Link
            href="/explorar"
            className="btn-pandapay-primary inline-block rounded-xl px-4 py-2 text-xs font-bold text-white"
          >
            Explorar boliches
          </Link>
        </GlassCard>
      ) : (
        <div className="space-y-4">
          {visible.map((item) => {
            const isUsed = item.status === "used";
            const isInactive = item.status !== "active";

            return (
              <GlassCard
                key={item.id}
                accent={
                  isInactive
                    ? "none"
                    : item.passType === "ticket"
                      ? "violet"
                      : "orange"
                }
                className={`flex items-center justify-between gap-4 p-4 ${
                  isInactive ? "opacity-65" : ""
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="text-sm font-bold text-white">{item.label}</p>
                  <p className="text-xs font-medium text-zinc-300">
                    {item.venueName}
                  </p>
                  {item.eventDate && (
                    <p className="text-[11px] text-zinc-400">
                      Fecha: {item.eventDate}
                      {item.entryWindow ? ` • Ingreso ${item.entryWindow}` : ""}
                    </p>
                  )}

                  {item.status === "active" ? (
                    <StatusBadge
                      label={
                        item.passType === "ticket"
                          ? "Disponible • 1 uso"
                          : "Disponible • Retiro en barra"
                      }
                      tone={item.passType === "ticket" ? "success" : "orange"}
                    />
                  ) : (
                    <StatusBadge
                      label={
                        isUsed && item.usedAt
                          ? `${item.passType === "ticket" ? "Utilizada" : "Entregado"} • ${new Date(item.usedAt).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" })} hs`
                          : item.status
                      }
                      tone="neutral"
                    />
                  )}
                </div>

                {/* Tarjeta blanca de alto contraste protegiendo el QR individual */}
                <div className="shrink-0 rounded-2xl bg-white p-2 shadow-lg">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.qrDataUrl}
                    alt={`QR ${item.label}`}
                    className={`h-28 w-28 ${isInactive ? "opacity-35 grayscale" : ""}`}
                  />
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
