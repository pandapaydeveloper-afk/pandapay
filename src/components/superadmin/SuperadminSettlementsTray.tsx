"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  evaluateSla24hStatus,
  formatArsFromCents,
  type VenueFinancialSummary,
  type VenuePayoutDTO,
} from "@/modules/settlements/contracts";

export interface PendingVenueSettlementItem {
  venueId: string;
  venueName: string;
  venueCode: string;
  pendingCents: number;
  pendingCount: number;
  oldestPendingAt: string;
}

export interface SuperadminPayoutRow extends VenuePayoutDTO {
  venueName: string;
  venueCode: string;
}

interface Props {
  globalSummary: VenueFinancialSummary;
  pendingQueues: PendingVenueSettlementItem[];
  recentPayouts: SuperadminPayoutRow[];
}

export function SuperadminSettlementsTray({
  globalSummary,
  pendingQueues,
  recentPayouts,
}: Props) {
  const router = useRouter();
  const [busyVenueId, setBusyVenueId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [refByVenue, setRefByVenue] = useState<Record<string, string>>({});
  const [notesByVenue, setNotesByVenue] = useState<Record<string, string>>({});
  const [fileByVenue, setFileByVenue] = useState<Record<string, File | null>>(
    {},
  );

  async function handleRegisterPayout(
    e: React.FormEvent,
    item: PendingVenueSettlementItem,
  ) {
    e.preventDefault();
    setFeedback(null);
    setErrorMsg(null);

    const reference = (refByVenue[item.venueId] ?? "").trim();
    if (reference.length < 3) {
      setErrorMsg(
        `Ingresá una referencia de transferencia válida para ${item.venueName}.`,
      );
      return;
    }

    setBusyVenueId(item.venueId);
    try {
      const formData = new FormData();
      formData.append("venueId", item.venueId);
      formData.append("transferReference", reference);
      const notes = (notesByVenue[item.venueId] ?? "").trim();
      if (notes) {
        formData.append("notes", notes);
      }
      const receipt = fileByVenue[item.venueId];
      if (receipt) {
        formData.append("receipt", receipt);
      }

      const res = await fetch("/api/superadmin/payouts", {
        method: "POST",
        body: formData,
      });

      const data = (await res.json()) as {
        error?: string;
        payout?: { total_transferred_cents: number; entries_settled: number };
      };

      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudo registrar la liquidación.");
        return;
      }

      const settledCents =
        data.payout?.total_transferred_cents ?? item.pendingCents;
      setFeedback(
        `Liquidación registrada para ${item.venueName}: ${formatArsFromCents(settledCents)} (${data.payout?.entries_settled ?? item.pendingCount} ventas conciliadas).`,
      );
      setRefByVenue((prev) => ({ ...prev, [item.venueId]: "" }));
      setNotesByVenue((prev) => ({ ...prev, [item.venueId]: "" }));
      setFileByVenue((prev) => ({ ...prev, [item.venueId]: null }));
      router.refresh();
    } finally {
      setBusyVenueId(null);
    }
  }

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-3 text-sm text-rose-200"
        >
          {errorMsg}
        </div>
      )}
      {feedback && (
        <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 text-sm text-emerald-200">
          {feedback}
        </div>
      )}

      {/* Métricas globales de PandaPay */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <GlassCard className="space-y-1">
          <p className="text-xs font-medium text-zinc-400">
            Volumen bruto global
          </p>
          <p className="text-2xl font-extrabold text-white">
            {formatArsFromCents(globalSummary.totalGrossCents)}
          </p>
          <p className="text-xs text-zinc-400">
            {globalSummary.totalSalesCount} ventas en plataforma
          </p>
        </GlassCard>

        <GlassCard accent="violet" className="space-y-1">
          <p className="text-xs font-medium text-zinc-400">
            Comisiones PandaPay (Split 1:N)
          </p>
          <p className="text-2xl font-extrabold text-[#C4B5FD]">
            {formatArsFromCents(globalSummary.totalPlatformFeeCents)}
          </p>
          <p className="text-xs text-zinc-400">
            {globalSummary.split.salesCount} ventas vía Split
          </p>
        </GlassCard>

        <GlassCard accent="orange" className="space-y-1">
          <p className="text-xs font-medium text-zinc-400">
            Pendiente a transferir (&lt; 24 h)
          </p>
          <p className="text-2xl font-extrabold text-[#FF8A3D]">
            {formatArsFromCents(globalSummary.pendingCentralizedCents)}
          </p>
          <p className="text-xs text-zinc-400">
            {pendingQueues.length} boliches en cola
          </p>
        </GlassCard>

        <GlassCard className="space-y-1">
          <p className="text-xs font-medium text-zinc-400">
            Transferido acumulado
          </p>
          <p className="text-2xl font-extrabold text-emerald-300">
            {formatArsFromCents(globalSummary.totalTransferredCents)}
          </p>
          <p className="text-xs text-zinc-400">
            Cobro Centralizado (0 % comisión PandaPay)
          </p>
        </GlassCard>
      </div>

      {/* Bandeja de Liquidaciones Pendientes (< 24 h) */}
      <GlassCard accent="orange" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-white">
              Bandeja de Liquidaciones Manuales (SLA &lt; 24 h)
            </h2>
            <p className="text-xs text-zinc-300">
              Saldos netos en Cobro Centralizado listos para transferir al
              boliche y conciliar con referencia y comprobante.
            </p>
          </div>
          <StatusBadge
            label={`${pendingQueues.length} pendientes`}
            tone={pendingQueues.length > 0 ? "warning" : "success"}
          />
        </div>

        {pendingQueues.length === 0 ? (
          <p className="text-xs text-zinc-300">
            No hay saldos pendientes de transferencia en Cobro Centralizado.
          </p>
        ) : (
          <div className="space-y-4">
            {pendingQueues.map((item) => {
              const sla = evaluateSla24hStatus(item.oldestPendingAt);
              const busy = busyVenueId === item.venueId;
              return (
                <form
                  key={item.venueId}
                  onSubmit={(e) => handleRegisterPayout(e, item)}
                  className="space-y-3 rounded-xl border border-white/10 bg-black/30 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-white">
                        {item.venueName}
                      </h3>
                      <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-xs text-[#FF8A3D]">
                        {item.venueCode}
                      </span>
                      <StatusBadge
                        label={
                          sla.state === "overdue"
                            ? `Vencido ${Math.floor(sla.hoursElapsed)} h`
                            : sla.state === "warning"
                              ? `Urgente ${Math.floor(sla.hoursElapsed)} h / 24 h`
                              : `En plazo (${Math.floor(sla.hoursElapsed)} h)`
                        }
                        tone={
                          sla.state === "overdue"
                            ? "danger"
                            : sla.state === "warning"
                              ? "warning"
                              : "success"
                        }
                      />
                    </div>

                    <div className="text-right">
                      <p className="text-lg font-extrabold text-[#FF8A3D]">
                        {formatArsFromCents(item.pendingCents)}
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        {item.pendingCount} ventas desde{" "}
                        {new Date(item.oldestPendingAt).toLocaleString("es-AR")}
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <input
                      type="text"
                      required
                      minLength={3}
                      value={refByVenue[item.venueId] ?? ""}
                      onChange={(e) =>
                        setRefByVenue((prev) => ({
                          ...prev,
                          [item.venueId]: e.target.value,
                        }))
                      }
                      placeholder="Referencia / CBU / Nro operación *"
                      className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
                    />
                    <input
                      type="text"
                      value={notesByVenue[item.venueId] ?? ""}
                      onChange={(e) =>
                        setNotesByVenue((prev) => ({
                          ...prev,
                          [item.venueId]: e.target.value,
                        }))
                      }
                      placeholder="Notas opcionales (ej. Banco Galicia)"
                      className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
                    />
                    <label className="flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-white/20 bg-black/30 px-3 py-2 text-xs text-zinc-300 hover:border-[#FF8A3D]/60">
                      <span className="truncate">
                        {fileByVenue[item.venueId]?.name ??
                          "Adjuntar comprobante (JPG/PNG/PDF)"}
                      </span>
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,.pdf"
                        onChange={(e) =>
                          setFileByVenue((prev) => ({
                            ...prev,
                            [item.venueId]: e.target.files?.[0] ?? null,
                          }))
                        }
                        className="sr-only"
                      />
                    </label>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={busy}
                      className="btn-pandapay-primary cursor-pointer rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                    >
                      {busy
                        ? "Registrando liquidación..."
                        : `Confirmar transferencia de ${formatArsFromCents(item.pendingCents)}`}
                    </button>
                  </div>
                </form>
              );
            })}
          </div>
        )}
      </GlassCard>

      {/* Historial reciente de transferencias */}
      <GlassCard className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-white">
            Últimas Liquidaciones Registradas
          </h2>
          <StatusBadge
            label={`${recentPayouts.length} registros`}
            tone="neutral"
          />
        </div>

        {recentPayouts.length === 0 ? (
          <p className="text-xs text-zinc-400">
            Aún no se registraron transferencias manuales.
          </p>
        ) : (
          <div className="space-y-2 text-xs">
            {recentPayouts.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/5 px-3.5 py-2.5"
              >
                <div>
                  <span className="font-semibold text-white">{p.venueName}</span>{" "}
                  <span className="font-mono text-[#FF8A3D]">
                    ({p.venueCode})
                  </span>{" "}
                  •{" "}
                  <strong className="text-emerald-300">
                    {formatArsFromCents(p.totalTransferredCents)}
                  </strong>{" "}
                  • Ref: <span className="font-mono">{p.transferReference}</span>
                </div>
                <div className="flex items-center gap-2 text-zinc-400">
                  <span>
                    {new Date(p.transferredAt).toLocaleString("es-AR")}
                  </span>
                  {p.receiptUrl && (
                    <a
                      href={`/api/settlements/receipt?payoutId=${p.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="glass-pill rounded-lg px-2.5 py-1 font-semibold text-[#FF8A3D] hover:bg-white/10"
                    >
                      Comprobante
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    </div>
  );
}
