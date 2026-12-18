"use client";

import { useMemo, useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  buildVenueLedgerCsv,
  evaluateSla24hStatus,
  formatArsFromCents,
  type VenueFinancialSummary,
  type VenueLedgerEntryDTO,
  type VenuePayoutDTO,
} from "@/modules/settlements/contracts";
import type { PaymentMode, SettlementStatus } from "@/types/domain";

interface VenueFinanceDashboardProps {
  venueName: string;
  summary: VenueFinancialSummary;
  entries: VenueLedgerEntryDTO[];
  payouts: VenuePayoutDTO[];
}

function settlementLabel(status: SettlementStatus): {
  label: string;
  tone: "success" | "warning" | "violet";
} {
  if (status === "settled_via_split") {
    return { label: "Liquidado Split", tone: "violet" };
  }
  if (status === "transferred") {
    return { label: "Transferido", tone: "success" };
  }
  return { label: "Pendiente < 24 h", tone: "warning" };
}

export function VenueFinanceDashboard({
  venueName,
  summary,
  entries,
  payouts,
}: VenueFinanceDashboardProps) {
  const [modeFilter, setModeFilter] = useState<"all" | PaymentMode>("all");

  const filteredEntries = useMemo(() => {
    const visible = entries.filter((e) => e.entryType !== "payout_debit");
    if (modeFilter === "all") return visible;
    return visible.filter((e) => e.paymentMode === modeFilter);
  }, [entries, modeFilter]);

  const sla = evaluateSla24hStatus(summary.oldestPendingAt);

  function handleExportCsv() {
    const csv = `\uFEFF${buildVenueLedgerCsv(filteredEntries)}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `pandapay-finanzas-${venueName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* KPIs Financieros Globales del Boliche */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <GlassCard className="space-y-1">
          <p className="text-xs font-medium text-zinc-400">Ventas brutas</p>
          <p className="text-2xl font-extrabold text-white">
            {formatArsFromCents(summary.totalGrossCents)}
          </p>
          <p className="text-xs text-zinc-400">
            {summary.totalSalesCount} operaciones confirmadas
          </p>
        </GlassCard>

        <GlassCard className="space-y-1">
          <p className="text-xs font-medium text-zinc-400">
            Arancel y cargos Mercado Pago
          </p>
          <p className="text-2xl font-extrabold text-zinc-100">
            {formatArsFromCents(
              summary.totalMpFeeCents + summary.totalMpChargesCents,
            )}
          </p>
          <p className="text-xs text-zinc-400">
            Arancel: {formatArsFromCents(summary.totalMpFeeCents)} • Otros:{" "}
            {formatArsFromCents(summary.totalMpChargesCents)}
          </p>
        </GlassCard>

        <GlassCard accent="violet" className="space-y-1">
          <p className="text-xs font-medium text-zinc-400">Comisión PandaPay</p>
          <p className="text-2xl font-extrabold text-[#C4B5FD]">
            {formatArsFromCents(summary.totalPlatformFeeCents)}
          </p>
          <p className="text-xs text-zinc-400">
            Solo Split 1:N • 0 % en Cobro Centralizado
          </p>
        </GlassCard>

        <GlassCard accent="orange" className="space-y-1">
          <p className="text-xs font-medium text-zinc-400">
            Neto correspondiente al boliche
          </p>
          <p className="text-2xl font-extrabold text-[#FF8A3D]">
            {formatArsFromCents(summary.totalNetToVenueCents)}
          </p>
          <p className="text-xs text-zinc-300">
            Importes reales conciliados por operación
          </p>
        </GlassCard>
      </div>

      {/* Separación explícita entre Split 1:N y Cobro Centralizado */}
      <div className="grid gap-5 lg:grid-cols-2">
        <GlassCard accent="violet" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-white">
              Resumen Split Payments 1:N
            </h2>
            <StatusBadge label={`${summary.split.salesCount} ventas`} tone="violet" />
          </div>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-white/5 p-3">
              <dt className="text-zinc-400">Bruto Split</dt>
              <dd className="mt-0.5 text-sm font-bold text-white">
                {formatArsFromCents(summary.split.grossCents)}
              </dd>
            </div>
            <div className="rounded-xl bg-white/5 p-3">
              <dt className="text-zinc-400">Arancel + cargos MP</dt>
              <dd className="mt-0.5 text-sm font-bold text-zinc-200">
                {formatArsFromCents(
                  summary.split.mpFeeCents + summary.split.mpChargesCents,
                )}
              </dd>
            </div>
            <div className="rounded-xl bg-white/5 p-3">
              <dt className="text-zinc-400">Comisión PandaPay</dt>
              <dd className="mt-0.5 text-sm font-bold text-[#C4B5FD]">
                {formatArsFromCents(summary.split.platformFeeCents)}
              </dd>
            </div>
            <div className="rounded-xl bg-white/5 p-3">
              <dt className="text-zinc-400">Neto acreditado directo</dt>
              <dd className="mt-0.5 text-sm font-bold text-emerald-300">
                {formatArsFromCents(summary.split.netToVenueCents)}
              </dd>
            </div>
          </dl>
        </GlassCard>

        <GlassCard accent="orange" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-white">
              Resumen Cobro Centralizado
            </h2>
            {summary.pendingCentralizedCents > 0 ? (
              <StatusBadge
                label={
                  sla.state === "overdue"
                    ? `Demorado (${Math.floor(sla.hoursElapsed)} h)`
                    : `Pendiente (${Math.floor(sla.hoursElapsed)} h / 24 h)`
                }
                tone={sla.state === "overdue" ? "danger" : "warning"}
              />
            ) : (
              <StatusBadge label="Sin saldo pendiente" tone="success" />
            )}
          </div>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-white/5 p-3">
              <dt className="text-zinc-400">Bruto Centralizado</dt>
              <dd className="mt-0.5 text-sm font-bold text-white">
                {formatArsFromCents(summary.centralized.grossCents)}
              </dd>
            </div>
            <div className="rounded-xl bg-white/5 p-3">
              <dt className="text-zinc-400">Arancel + cargos MP</dt>
              <dd className="mt-0.5 text-sm font-bold text-zinc-200">
                {formatArsFromCents(
                  summary.centralized.mpFeeCents +
                    summary.centralized.mpChargesCents,
                )}
              </dd>
            </div>
            <div className="rounded-xl border border-[#FF6B2B]/30 bg-[#FF6B2B]/10 p-3">
              <dt className="text-zinc-300">Saldo pendiente (&lt; 24 h)</dt>
              <dd className="mt-0.5 text-sm font-extrabold text-[#FF8A3D]">
                {formatArsFromCents(summary.pendingCentralizedCents)}
              </dd>
            </div>
            <div className="rounded-xl bg-white/5 p-3">
              <dt className="text-zinc-400">Ya transferido por PandaPay</dt>
              <dd className="mt-0.5 text-sm font-bold text-emerald-300">
                {formatArsFromCents(summary.totalTransferredCents)}
              </dd>
            </div>
          </dl>
        </GlassCard>
      </div>

      {/* Historial de Liquidaciones Manuales */}
      <GlassCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white">
              Liquidaciones y Transferencias Recibidas
            </h2>
            <p className="text-xs text-zinc-400">
              Transferencias registradas por PandaPay dentro de las 24 horas en
              modalidad Cobro Centralizado.
            </p>
          </div>
          <StatusBadge
            label={`${payouts.length} transferencias`}
            tone="neutral"
          />
        </div>

        {payouts.length === 0 ? (
          <p className="text-xs text-zinc-400">
            Todavía no hay transferencias manuales registradas para este
            boliche.
          </p>
        ) : (
          <div className="space-y-2.5 text-xs">
            {payouts.map((payout) => (
              <div
                key={payout.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-emerald-300">
                      {formatArsFromCents(payout.totalTransferredCents)}
                    </span>
                    <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-[11px] text-zinc-200">
                      Ref: {payout.transferReference}
                    </span>
                  </div>
                  <p className="text-zinc-400">
                    Transferido el{" "}
                    {new Date(payout.transferredAt).toLocaleString("es-AR")} •
                    Período{" "}
                    {new Date(payout.coveredFrom).toLocaleDateString("es-AR")} –{" "}
                    {new Date(payout.coveredTo).toLocaleDateString("es-AR")}
                  </p>
                  {payout.notes && (
                    <p className="text-zinc-300">Nota: {payout.notes}</p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <StatusBadge label="Completada" tone="success" />
                  {payout.receiptUrl && (
                    <a
                      href={`/api/settlements/receipt?payoutId=${payout.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="glass-pill rounded-lg px-3 py-1.5 font-semibold text-[#FF8A3D] hover:bg-white/10"
                    >
                      Ver comprobante
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </GlassCard>

      {/* Detalle de Movimientos del Libro Contable */}
      <GlassCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">
              Detalle de Ventas Conciliadas
            </h2>
            <p className="text-xs text-zinc-400">
              Desglose real informado por Mercado Pago por cada operación.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "all", label: "Todas" },
                { id: "split", label: "Split 1:N" },
                { id: "centralized", label: "Centralizado" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setModeFilter(opt.id)}
                className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  modeFilter === opt.id
                    ? "bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] text-white"
                    : "glass-pill text-zinc-300 hover:bg-white/10"
                }`}
              >
                {opt.label}
              </button>
            ))}

            <button
              type="button"
              disabled={filteredEntries.length === 0}
              onClick={handleExportCsv}
              className="glass-pill cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold text-[#C4B5FD] hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-45"
            >
              Exportar CSV
            </button>
          </div>
        </div>

        {filteredEntries.length === 0 ? (
          <p className="text-xs text-zinc-400">
            No hay movimientos registrados en esta categoría todavía.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-zinc-400">
                  <th className="py-2 pr-3 font-medium">Fecha</th>
                  <th className="px-3 py-2 font-medium">Modalidad</th>
                  <th className="px-3 py-2 text-right font-medium">Bruto</th>
                  <th className="px-3 py-2 text-right font-medium">
                    Arancel MP
                  </th>
                  <th className="px-3 py-2 text-right font-medium">Cargos MP</th>
                  <th className="px-3 py-2 text-right font-medium">
                    Comisión PandaPay
                  </th>
                  <th className="px-3 py-2 text-right font-medium">
                    Neto boliche
                  </th>
                  <th className="py-2 pl-3 text-right font-medium">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredEntries.map((entry) => {
                  const badge = settlementLabel(entry.settlementStatus);
                  return (
                    <tr key={entry.id} className="text-zinc-200">
                      <td className="py-2.5 pr-3 whitespace-nowrap text-zinc-300">
                        {new Date(entry.createdAt).toLocaleString("es-AR")}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {entry.paymentMode === "split"
                          ? "Split 1:N"
                          : "Centralizado"}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        {formatArsFromCents(entry.grossCents)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-zinc-300">
                        {formatArsFromCents(entry.mpFeeCents)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-zinc-400">
                        {formatArsFromCents(entry.mpChargesCents)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-[#C4B5FD]">
                        {formatArsFromCents(entry.platformFeeCents)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-[#FF8A3D]">
                        {formatArsFromCents(entry.netToVenueCents)}
                      </td>
                      <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                        <StatusBadge label={badge.label} tone={badge.tone} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>
    </div>
  );
}
