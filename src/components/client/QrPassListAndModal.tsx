"use client";

import type { WalletQrPassItem } from "@/app/api/client/my-qrs/route";
import { PandaBartenderToken } from "@/components/brand/PandaBartenderToken";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";

export function QrAvailabilityBadge({ item }: { item: WalletQrPassItem }) {
  if (item.status === "preparing") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#FF8A3D]" />
        Preparando
      </span>
    );
  }

  if (item.qrLocked) {
    return (
      <StatusBadge label="Se desbloquea 30 min antes" tone="violet" />
    );
  }

  if (item.status === "active") {
    return (
      <StatusBadge
        label={
          item.passType === "ticket"
            ? "Disponible • 1 uso"
            : "Disponible • Retiro en barra"
        }
        tone={item.passType === "ticket" ? "success" : "orange"}
      />
    );
  }

  const isUsed = item.status === "used";
  return (
    <StatusBadge
      label={
        isUsed && item.usedAt
          ? `${item.passType === "ticket" ? "Utilizada" : "Entregado"} • ${new Date(item.usedAt).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" })} hs`
          : item.status
      }
      tone="neutral"
    />
  );
}

/**
 * Listado compacto de ítems comprados (foto, nombre/tipo y estado de disponibilidad).
 * No despliega el código QR hasta que el usuario selecciona el ítem específico.
 */
export function QrPassItemList({
  items,
  onSelect,
}: {
  items: WalletQrPassItem[];
  onSelect: (item: WalletQrPassItem) => void;
}) {
  return (
    <div className="space-y-2.5">
      {items.map((item) => {
        const isPreparing = item.status === "preparing";
        const isInactive = item.status !== "active" && !isPreparing;

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item)}
            className={`glass-card flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl p-3 text-left transition hover:border-white/25 ${
              isInactive ? "opacity-65" : ""
            }`}
          >
            <div className="flex min-w-0 flex-1 items-center gap-3">
              {item.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.imageUrl}
                  alt={item.label}
                  className="h-14 w-14 shrink-0 rounded-xl border border-white/10 object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/10 text-[10px] font-bold text-zinc-300 uppercase">
                  {item.passType === "ticket" ? "Entrada" : "Trago"}
                </div>
              )}

              <div className="min-w-0 flex-1 space-y-1">
                <p className="truncate text-sm font-bold text-white">
                  {item.label}
                </p>
                <p className="text-[11px] text-zinc-400">
                  {item.passType === "ticket"
                    ? `Entrada${item.eventDate ? ` • ${item.eventDate}` : ""}`
                    : "Consumición en barra"}
                </p>
                <QrAvailabilityBadge item={item} />
              </div>
            </div>

            <span className="glass-pill shrink-0 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold text-[#FF8A3D]">
              {item.qrLocked
                ? "Bloqueado ›"
                : isPreparing
                  ? "Ver estado ›"
                  : "Ver QR ›"}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Vista individual del QR desplegado únicamente al seleccionar un ítem del listado.
 */
export function QrPassDetailModal({
  item,
  onClose,
}: {
  item: WalletQrPassItem | null;
  onClose: () => void;
}) {
  if (!item) return null;

  const isPreparing = item.status === "preparing";
  const isInactive = item.status !== "active" && !isPreparing;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`QR ${item.label}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
    >
      <GlassCard
        accent={
          isInactive
            ? "none"
            : item.passType === "ticket"
              ? "violet"
              : "orange"
        }
        className="w-full max-w-sm space-y-4 p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs font-semibold text-[#FF8A3D]">
              {item.venueName}
            </p>
            <h2 className="text-base font-extrabold text-white">
              {item.label}
            </h2>
            {item.eventDate && (
              <p className="text-[11px] text-zinc-400">
                Fecha: {item.eventDate}
                {item.entryWindow ? ` • Ingreso ${item.entryWindow}` : ""}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="glass-pill shrink-0 cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/10"
          >
            ← Volver
          </button>
        </div>

        <div className="flex justify-center">
          <QrAvailabilityBadge item={item} />
        </div>

        {item.qrLocked || !item.qrDataUrl ? (
          <div className="space-y-2 rounded-2xl border border-[#7C3AED]/40 bg-[#7C3AED]/15 p-4 text-center">
            <p className="text-sm font-bold text-white">
              QR protegido hasta 30 min antes del inicio
            </p>
            <p className="text-xs leading-relaxed text-zinc-200">
              Tu entrada está confirmada. Para evitar reventas o usos anticipados,
              el código QR se habilitará automáticamente a partir de:
            </p>
            {item.unlocksAt && (
              <p className="font-mono text-sm font-extrabold text-[#FF8A3D]">
                {new Date(item.unlocksAt).toLocaleString("es-AR", {
                  day: "2-digit",
                  month: "2-digit",
                  hour: "2-digit",
                  minute: "2-digit",
                })}{" "}
                hs
              </p>
            )}
          </div>
        ) : isPreparing && item.passType === "consumption" ? (
          <div className="space-y-4 text-center">
            <div className="flex flex-col items-center justify-center">
              <PandaBartenderToken />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/35 px-4 py-3 text-left">
              <div>
                <p className="text-[11px] font-medium text-zinc-400 uppercase">
                  PIN de retiro
                </p>
                <p className="font-mono text-2xl font-black tracking-[0.28em] text-[#FF8A3D]">
                  {item.pickupPin ?? "---"}
                </p>
              </div>
              <div className="shrink-0 rounded-xl bg-white p-1.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.qrDataUrl}
                  alt={`QR ${item.label}`}
                  className="h-16 w-16"
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4">
            <div className="rounded-3xl bg-white p-3 shadow-2xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.qrDataUrl}
                alt={`QR ${item.label}`}
                className={`h-52 w-52 ${isInactive ? "opacity-35 grayscale" : ""}`}
              />
            </div>

            {item.passType === "consumption" &&
              item.pickupPin &&
              item.status === "active" && (
                <div className="flex items-center gap-2.5 rounded-2xl border border-[#FF8A3D]/45 bg-[#FF6B2B]/15 px-4 py-2">
                  <span className="text-xs font-semibold text-zinc-200">
                    PIN de barra:
                  </span>
                  <span className="font-mono text-xl font-black tracking-[0.24em] text-[#FF8A3D]">
                    {item.pickupPin}
                  </span>
                </div>
              )}
          </div>
        )}
      </GlassCard>
    </div>
  );
}
