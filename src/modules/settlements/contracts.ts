import type {
  LedgerEntryType,
  PaymentMode,
  PayoutStatus,
  SettlementStatus,
} from "@/types/domain";

/**
 * Importes reales conciliados con Mercado Pago sin asumir fórmulas fijas
 * ni equiparar descuentos de Split 1:N con Cobro Centralizado.
 */
export interface ReconciledMercadoPagoAmounts {
  paymentMode: PaymentMode;
  grossCents: number;
  mpFeeCents: number;
  mpChargesCents: number;
  platformFeeCents: number;
  netToVenueCents: number;
  rawSnapshot: Record<string, unknown>;
}

export interface VenueLedgerEntryDTO {
  id: string;
  venueId: string;
  orderId: string | null;
  payoutId: string | null;
  paymentMode: PaymentMode;
  entryType: LedgerEntryType;
  grossCents: number;
  mpFeeCents: number;
  mpChargesCents: number;
  platformFeeCents: number;
  netToVenueCents: number;
  settlementStatus: SettlementStatus;
  createdAt: string;
}

export interface VenuePayoutDTO {
  id: string;
  venueId: string;
  totalTransferredCents: number;
  coveredFrom: string;
  coveredTo: string;
  transferReference: string;
  receiptUrl: string | null;
  status: PayoutStatus;
  transferredAt: string;
  notes?: string | null;
}

export interface ModalityBreakdown {
  salesCount: number;
  grossCents: number;
  mpFeeCents: number;
  mpChargesCents: number;
  platformFeeCents: number;
  netToVenueCents: number;
}

export interface VenueFinancialSummary {
  totalSalesCount: number;
  totalGrossCents: number;
  totalMpFeeCents: number;
  totalMpChargesCents: number;
  totalPlatformFeeCents: number;
  totalNetToVenueCents: number;
  pendingCentralizedCents: number;
  pendingCentralizedCount: number;
  oldestPendingAt: string | null;
  totalTransferredCents: number;
  split: ModalityBreakdown;
  centralized: ModalityBreakdown;
}

export type Sla24hState = "none" | "on_time" | "warning" | "overdue";

/**
 * Calcula el saldo pendiente a transferir exclusivamente sobre movimientos
 * en modalidad centralizada con estado pending_transfer.
 */
export function calculatePendingCentralizedBalanceCents(
  entries: readonly VenueLedgerEntryDTO[],
): number {
  return entries.reduce((acc, entry) => {
    if (
      entry.paymentMode === "centralized" &&
      entry.entryType === "sale_credit" &&
      entry.settlementStatus === "pending_transfer"
    ) {
      return acc + entry.netToVenueCents;
    }
    return acc;
  }, 0);
}

function emptyBreakdown(): ModalityBreakdown {
  return {
    salesCount: 0,
    grossCents: 0,
    mpFeeCents: 0,
    mpChargesCents: 0,
    platformFeeCents: 0,
    netToVenueCents: 0,
  };
}

/**
 * Consolida el resumen financiero separado por modalidad (Split 1:N vs Cobro Centralizado)
 * sin asumir fórmulas fijas y usando únicamente importes reales conciliados.
 */
export function summarizeVenueFinance(
  entries: readonly VenueLedgerEntryDTO[],
  payouts: readonly VenuePayoutDTO[] = [],
): VenueFinancialSummary {
  const split = emptyBreakdown();
  const centralized = emptyBreakdown();
  let pendingCentralizedCents = 0;
  let pendingCentralizedCount = 0;
  let oldestPendingAt: string | null = null;

  for (const entry of entries) {
    if (entry.entryType === "payout_debit") continue;

    const sign = entry.entryType === "refund_debit" ? -1 : 1;
    const target = entry.paymentMode === "split" ? split : centralized;

    if (entry.entryType === "sale_credit") {
      target.salesCount += 1;
    }
    target.grossCents += sign * entry.grossCents;
    target.mpFeeCents += sign * entry.mpFeeCents;
    target.mpChargesCents += sign * entry.mpChargesCents;
    target.platformFeeCents += sign * entry.platformFeeCents;
    target.netToVenueCents += sign * entry.netToVenueCents;

    if (
      entry.paymentMode === "centralized" &&
      entry.entryType === "sale_credit" &&
      entry.settlementStatus === "pending_transfer"
    ) {
      pendingCentralizedCents += entry.netToVenueCents;
      pendingCentralizedCount += 1;
      if (!oldestPendingAt || entry.createdAt < oldestPendingAt) {
        oldestPendingAt = entry.createdAt;
      }
    }
  }

  const totalTransferredCents = payouts.reduce((acc, payout) => {
    if (payout.status === "completed") {
      return acc + payout.totalTransferredCents;
    }
    return acc;
  }, 0);

  return {
    totalSalesCount: split.salesCount + centralized.salesCount,
    totalGrossCents: split.grossCents + centralized.grossCents,
    totalMpFeeCents: split.mpFeeCents + centralized.mpFeeCents,
    totalMpChargesCents: split.mpChargesCents + centralized.mpChargesCents,
    totalPlatformFeeCents: split.platformFeeCents + centralized.platformFeeCents,
    totalNetToVenueCents: split.netToVenueCents + centralized.netToVenueCents,
    pendingCentralizedCents,
    pendingCentralizedCount,
    oldestPendingAt,
    totalTransferredCents,
    split,
    centralized,
  };
}

/**
 * Evalúa el estado de SLA de 24 h para transferencias pendientes en Cobro Centralizado.
 */
export function evaluateSla24hStatus(
  oldestPendingAt: string | null,
  nowMs = Date.now(),
): { state: Sla24hState; hoursElapsed: number } {
  if (!oldestPendingAt) {
    return { state: "none", hoursElapsed: 0 };
  }
  const elapsedMs = Math.max(0, nowMs - new Date(oldestPendingAt).getTime());
  const hoursElapsed = elapsedMs / (1000 * 60 * 60);
  if (hoursElapsed >= 24) {
    return { state: "overdue", hoursElapsed };
  }
  if (hoursElapsed >= 18) {
    return { state: "warning", hoursElapsed };
  }
  return { state: "on_time", hoursElapsed };
}

export function formatArsFromCents(cents: number): string {
  return (cents / 100).toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export interface DbVenueLedgerEntryRow {
  id: string;
  venue_id: string;
  order_id: string | null;
  payout_id: string | null;
  payment_mode: PaymentMode;
  entry_type: LedgerEntryType;
  gross_cents: number;
  mp_fee_cents: number;
  mp_charges_cents: number;
  platform_fee_cents: number;
  net_to_venue_cents: number;
  settlement_status: SettlementStatus;
  created_at: string;
}

export interface DbVenuePayoutRow {
  id: string;
  venue_id: string;
  total_transferred_cents: number;
  covered_from: string;
  covered_to: string;
  transfer_reference: string;
  receipt_url: string | null;
  status: PayoutStatus;
  transferred_at: string;
  notes: string | null;
}

export function mapLedgerRowToDto(
  row: DbVenueLedgerEntryRow,
): VenueLedgerEntryDTO {
  return {
    id: row.id,
    venueId: row.venue_id,
    orderId: row.order_id,
    payoutId: row.payout_id,
    paymentMode: row.payment_mode,
    entryType: row.entry_type,
    grossCents: row.gross_cents,
    mpFeeCents: row.mp_fee_cents,
    mpChargesCents: row.mp_charges_cents,
    platformFeeCents: row.platform_fee_cents,
    netToVenueCents: row.net_to_venue_cents,
    settlementStatus: row.settlement_status,
    createdAt: row.created_at,
  };
}

export function mapPayoutRowToDto(row: DbVenuePayoutRow): VenuePayoutDTO {
  return {
    id: row.id,
    venueId: row.venue_id,
    totalTransferredCents: row.total_transferred_cents,
    coveredFrom: row.covered_from,
    coveredTo: row.covered_to,
    transferReference: row.transfer_reference,
    receiptUrl: row.receipt_url,
    status: row.status,
    transferredAt: row.transferred_at,
    notes: row.notes,
  };
}

export function buildVenueLedgerCsv(
  entries: readonly VenueLedgerEntryDTO[],
): string {
  const header = [
    "Fecha",
    "Modalidad",
    "Tipo",
    "OrdenID",
    "BrutoARS",
    "ArancelMP_ARS",
    "CargosMP_ARS",
    "ComisionPandaPay_ARS",
    "NetoBolicheARS",
    "EstadoLiquidacion",
  ].join(",");

  const rows = entries.map((e) =>
    [
      escapeCsvCell(new Date(e.createdAt).toISOString()),
      escapeCsvCell(e.paymentMode),
      escapeCsvCell(e.entryType),
      escapeCsvCell(e.orderId ?? ""),
      (e.grossCents / 100).toFixed(2),
      (e.mpFeeCents / 100).toFixed(2),
      (e.mpChargesCents / 100).toFixed(2),
      (e.platformFeeCents / 100).toFixed(2),
      (e.netToVenueCents / 100).toFixed(2),
      escapeCsvCell(e.settlementStatus),
    ].join(","),
  );

  return [header, ...rows].join("\r\n");
}
