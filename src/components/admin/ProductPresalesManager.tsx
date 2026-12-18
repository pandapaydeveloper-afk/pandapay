"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatDateTimeArs } from "@/lib/date/format";
import {
  calculateDiscountedPriceCents,
  getRemainingPresaleUnits,
  isProductPresaleActive,
} from "@/modules/catalog/presales";
import { formatMoneyArsFromCents } from "@/modules/ticketing/recurrence";
import type { ProductPresale } from "@/types/domain";

export interface PresaleProductOption {
  id: string;
  name: string;
  price_cents: number;
  is_available: boolean;
}

export function ProductPresalesManager({
  venueId,
  venueName,
  products,
  presales,
}: {
  venueId: string;
  venueName: string;
  products: PresaleProductOption[];
  presales: ProductPresale[];
}) {
  const router = useRouter();
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [discountPercent, setDiscountPercent] = useState("15");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [maxUnits, setMaxUnits] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const selectedProduct = products.find((p) => p.id === productId) ?? null;
  const discountNum = Number(discountPercent || "0");
  const previewPriceCents = selectedProduct
    ? calculateDiscountedPriceCents(selectedProduct.price_cents, discountNum)
    : 0;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/catalog/presales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          venueId,
          productId,
          title: title.trim() || null,
          discountPercent: Number(discountPercent),
          startsAt,
          endsAt,
          maxUnits: maxUnits.trim() ? Number(maxUnits) : null,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudo crear la preventa.");
        return;
      }
      setTitle("");
      setMaxUnits("");
      setFeedback("Venta anticipada de consumición creada con descuento automático.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function togglePresale(presale: ProductPresale) {
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/catalog/presales", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          venueId,
          presaleId: presale.id,
          isActive: !presale.is_active,
        }),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        setErrorMsg(data.error ?? "No se pudo actualizar.");
        return;
      }
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function deletePresale(presaleId: string) {
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await fetch(
        `/api/admin/catalog/presales?venueId=${encodeURIComponent(venueId)}&presaleId=${encodeURIComponent(presaleId)}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        setErrorMsg(data.error ?? "No se pudo eliminar.");
        return;
      }
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const productById = new Map(products.map((p) => [p.id, p]));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-white">
            Venta Anticipada de Consumiciones — {venueName}
          </h1>
          <p className="text-xs text-zinc-300">
            Configurá rebajas promocionales por ítem/combo, ventana de vigencia
            (inicio y cutoff) y cupo opcional con descuento automático en el carrito.
          </p>
        </div>
        <Link
          href="/admin/consumiciones"
          className="glass-pill rounded-xl px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/10"
        >
          ← Volver a Consumiciones
        </Link>
      </div>

      {errorMsg && (
        <p role="alert" className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
          {errorMsg}
        </p>
      )}
      {feedback && (
        <p className="rounded-xl bg-emerald-500/15 px-3 py-2 text-xs text-emerald-200">
          {feedback}
        </p>
      )}

      <GlassCard accent="orange" className="space-y-4">
        <h2 className="text-base font-bold text-white">
          Nueva Preventa Promocional de Barra
        </h2>
        {products.length === 0 ? (
          <p className="text-xs text-zinc-300">
            Primero cargá consumiciones o combos en{" "}
            <Link href="/admin/consumiciones" className="underline text-[#FF8A3D]">
              Consumiciones
            </Link>
            .
          </p>
        ) : (
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="block text-xs text-zinc-300">
                  Ítem o combo
                </label>
                <select
                  required
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#12101B] px-3 py-2 text-sm text-white"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatMoneyArsFromCents(p.price_cents)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-xs text-zinc-300">
                  Porcentaje de rebaja (% OFF)
                </label>
                <input
                  type="number"
                  min={1}
                  max={95}
                  required
                  value={discountPercent}
                  onChange={(e) => setDiscountPercent(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-sm text-white"
                />
              </div>
            </div>

            {selectedProduct && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FF6B2B]/30 bg-[#FF6B2B]/10 px-3 py-2 text-xs">
                <span className="text-zinc-200">
                  Precio regular:{" "}
                  <span className="line-through text-zinc-400">
                    {formatMoneyArsFromCents(selectedProduct.price_cents)}
                  </span>
                </span>
                <span className="font-mono font-bold text-[#FF8A3D]">
                  Precio preventa ({discountNum}% OFF):{" "}
                  {formatMoneyArsFromCents(previewPriceCents)}
                </span>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="block text-xs text-zinc-300">
                  Inicio de vigencia
                </label>
                <input
                  type="datetime-local"
                  required
                  value={startsAt}
                  onChange={(e) => setStartsAt(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs text-zinc-300">
                  Cierre / Cutoff de preventa
                </label>
                <input
                  type="datetime-local"
                  required
                  value={endsAt}
                  onChange={(e) => setEndsAt(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="block text-xs text-zinc-300">
                  Etiqueta promocional (opcional)
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej: Previa 15% OFF hasta las 01:00"
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs text-zinc-300">
                  Límite de unidades promocionales (opcional)
                </label>
                <input
                  type="number"
                  min={1}
                  value={maxUnits}
                  onChange={(e) => setMaxUnits(e.target.value)}
                  placeholder="Sin límite si se deja vacío"
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-sm text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="btn-pandapay-primary cursor-pointer rounded-xl px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {busy ? "Guardando..." : "Activar preventa de consumición"}
            </button>
          </form>
        )}
      </GlassCard>

      <GlassCard className="space-y-3">
        <h2 className="text-base font-bold text-white">
          Preventas Configuradas ({presales.length})
        </h2>
        {presales.length === 0 ? (
          <p className="text-xs text-zinc-400">
            Todavía no hay preventas anticipadas configuradas para barra.
          </p>
        ) : (
          <div className="space-y-2.5">
            {presales.map((pr) => {
              const prod = productById.get(pr.product_id);
              const activeNow = isProductPresaleActive(pr);
              const remaining = getRemainingPresaleUnits(pr);
              const finalCents = prod
                ? calculateDiscountedPriceCents(
                    prod.price_cents,
                    pr.discount_percent,
                  )
                : null;

              return (
                <div
                  key={pr.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-white">
                        {prod?.name ?? "Producto"}
                      </span>
                      <StatusBadge
                        label={`${pr.discount_percent}% OFF`}
                        tone="orange"
                      />
                      <StatusBadge
                        label={
                          activeNow
                            ? "Vigente ahora"
                            : pr.is_active
                              ? "Programada / Finalizada"
                              : "Pausada"
                        }
                        tone={activeNow ? "success" : "neutral"}
                      />
                    </div>
                    {pr.title && (
                      <p className="text-xs text-violet-200">{pr.title}</p>
                    )}
                    <p className="text-xs text-zinc-400">
                      {prod && finalCents !== null && (
                        <>
                          <span className="line-through">
                            {formatMoneyArsFromCents(prod.price_cents)}
                          </span>{" "}
                          →{" "}
                          <strong className="font-mono text-[#FF8A3D]">
                            {formatMoneyArsFromCents(finalCents)}
                          </strong>{" "}
                          •{" "}
                        </>
                      )}
                      {formatDateTimeArs(pr.starts_at)} hasta{" "}
                      {formatDateTimeArs(pr.ends_at)}
                    </p>
                    <p className="font-mono text-[11px] text-zinc-300">
                      Vendidas: {pr.units_sold} • Reservadas: {pr.units_reserved}
                      {pr.max_units !== null
                        ? ` • Cupo restante: ${remaining}/${pr.max_units}`
                        : " • Sin límite de unidades"}
                    </p>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void togglePresale(pr)}
                      className="glass-pill cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      {pr.is_active ? "Pausar" : "Reactivar"}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void deletePresale(pr.id)}
                      className="cursor-pointer rounded-lg bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-200"
                    >
                      Eliminar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </GlassCard>
    </div>
  );
}
