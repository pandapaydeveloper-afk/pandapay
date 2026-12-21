"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";

export interface CourtesyTicketOption {
  batchId: string;
  label: string;
  availableStock: number;
}

export interface CourtesyProductOption {
  id: string;
  name: string;
}

export interface CourtesyHistoryRow {
  id: string;
  created_at: string;
  after_data: Record<string, unknown> | null;
}

interface CourtesyManagerProps {
  venueId: string;
  canGrantTickets: boolean;
  canGrantDrinks: boolean;
  ticketOptions: CourtesyTicketOption[];
  productOptions: CourtesyProductOption[];
  initialHistory: CourtesyHistoryRow[];
}

export function CourtesyManager({
  venueId,
  canGrantTickets,
  canGrantDrinks,
  ticketOptions,
  productOptions,
  initialHistory,
}: CourtesyManagerProps) {
  const router = useRouter();
  const defaultType: "ticket" | "product" = canGrantTickets
    ? "ticket"
    : "product";

  const [itemType, setItemType] = useState<"ticket" | "product">(defaultType);
  const [ticketBatchId, setTicketBatchId] = useState(
    ticketOptions[0]?.batchId ?? "",
  );
  const [productId, setProductId] = useState(productOptions[0]?.id ?? "");
  const [recipientIdentifier, setRecipientIdentifier] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const selectedRefId = itemType === "ticket" ? ticketBatchId : productId;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusy(true);

    try {
      const res = await fetch("/api/admin/courtesy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          venueId,
          itemType,
          itemRefId: selectedRefId,
          recipientIdentifier,
          quantity: Number(quantity || "1"),
          reason: reason.trim() || undefined,
        }),
      });

      const data = (await res.json()) as {
        error?: string;
        qrCount?: number;
        itemLabel?: string;
        recipient?: { fullName?: string | null; email?: string | null };
      };

      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudo emitir el pase FREE.");
        return;
      }

      setSuccessMsg(
        `¡Listo! Se enviaron ${data.qrCount ?? 1} QR(s) FREE de "${data.itemLabel}" a ${data.recipient?.fullName || data.recipient?.email || recipientIdentifier}.`,
      );
      setRecipientIdentifier("");
      setQuantity("1");
      setReason("");
      router.refresh();
    } catch {
      setErrorMsg("Error de conexión al otorgar el pase FREE.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <GlassCard accent="orange" className="space-y-4">
        <div className="space-y-1">
          <StatusBadge label="Cortesías & Lista FREE" tone="orange" />
          <h2 className="text-lg font-bold text-white">
            Otorgar Entradas o Consumiciones FREE ($0)
          </h2>
          <p className="text-xs text-zinc-300">
            Emití QRs individuales sin cargo directo a la cuenta de cualquier
            cliente registrado (por Email o DNI), con descuento automático de
            stock y trazabilidad en auditoría.
          </p>
        </div>

        {/* Selector Entrada vs Consumición */}
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-black/40 p-1">
          <button
            type="button"
            disabled={!canGrantTickets}
            onClick={() => setItemType("ticket")}
            className={`cursor-pointer rounded-lg py-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
              itemType === "ticket"
                ? "bg-gradient-to-r from-[#7C3AED] to-[#FF6B2B] text-white"
                : "text-zinc-300 hover:text-white"
            }`}
          >
            Entrada FREE
          </button>
          <button
            type="button"
            disabled={!canGrantDrinks}
            onClick={() => setItemType("product")}
            className={`cursor-pointer rounded-lg py-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
              itemType === "product"
                ? "bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] text-white"
                : "text-zinc-300 hover:text-white"
            }`}
          >
            Consumición FREE
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-zinc-200">
              {itemType === "ticket"
                ? "Evento / Tanda de Entrada"
                : "Consumición / Trago"}
            </label>
            {itemType === "ticket" ? (
              ticketOptions.length === 0 ? (
                <p className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                  No hay tandas de entradas activas con stock disponible.
                </p>
              ) : (
                <select
                  value={ticketBatchId}
                  onChange={(e) => setTicketBatchId(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2.5 text-sm text-white"
                >
                  {ticketOptions.map((opt) => (
                    <option key={opt.batchId} value={opt.batchId}>
                      {opt.label} ({opt.availableStock} disp.)
                    </option>
                  ))}
                </select>
              )
            ) : productOptions.length === 0 ? (
              <p className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                No hay consumiciones activas en el catálogo del boliche.
              </p>
            ) : (
              <select
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2.5 text-sm text-white"
              >
                {productOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1 sm:col-span-2">
              <label className="block text-xs font-semibold text-zinc-200">
                Email o DNI del cliente en PandaPay
              </label>
              <input
                type="text"
                required
                value={recipientIdentifier}
                onChange={(e) => setRecipientIdentifier(e.target.value)}
                placeholder="cliente@email.com o 40123456"
                className="w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2.5 text-sm text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-zinc-200">
                Cantidad
              </label>
              <input
                type="number"
                min={1}
                max={20}
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2.5 font-mono text-sm text-white"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-zinc-200">
              Motivo / Lista (opcional)
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ej: Invitado VIP, Lista PR, Cumpleaños"
              className="w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2.5 text-sm text-white"
            />
          </div>

          {errorMsg && (
            <p
              role="alert"
              className="rounded-xl bg-rose-500/15 px-3 py-2.5 text-xs text-rose-200"
            >
              {errorMsg}
            </p>
          )}
          {successMsg && (
            <p
              role="status"
              className="rounded-xl bg-emerald-500/15 px-3 py-2.5 text-xs text-emerald-200"
            >
              {successMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={busy || !selectedRefId}
            className="btn-pandapay-primary w-full cursor-pointer rounded-xl px-5 py-3 text-sm font-bold text-white disabled:opacity-50"
          >
            {busy ? "Emitiendo pases FREE..." : "Emitir QRs FREE ahora"}
          </button>
        </form>
      </GlassCard>

      <GlassCard className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">
            Últimos pases FREE otorgados
          </h3>
          <StatusBadge label={`${initialHistory.length}`} tone="violet" />
        </div>

        {initialHistory.length === 0 ? (
          <p className="text-xs text-zinc-400">
            Todavía no se emitieron entradas o consumiciones FREE en este
            boliche.
          </p>
        ) : (
          <div className="space-y-2">
            {initialHistory.map((row) => {
              const info = row.after_data ?? {};
              const isTicket = info.item_type === "ticket";
              return (
                <div
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/35 px-3.5 py-2.5 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge
                        label={isTicket ? "Entrada FREE" : "Trago FREE"}
                        tone={isTicket ? "violet" : "orange"}
                      />
                      <span className="font-bold text-white">
                        {String(info.item_label ?? "Pase FREE")}
                      </span>
                    </div>
                    <p className="text-zinc-300">
                      Para:{" "}
                      <strong className="text-white">
                        {String(
                          info.buyer_name ??
                            info.buyer_email ??
                            info.buyer_dni ??
                            "Cliente",
                        )}
                      </strong>{" "}
                      • Cantidad:{" "}
                      <span className="font-mono text-[#FF8A3D]">
                        {String(info.quantity ?? 1)}
                      </span>
                      {info.reason ? ` • ${String(info.reason)}` : ""}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-zinc-400">
                    {new Date(row.created_at).toLocaleString("es-AR")}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </GlassCard>
    </div>
  );
}
