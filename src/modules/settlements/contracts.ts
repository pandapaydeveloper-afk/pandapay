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
}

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
      entry.settlementStatus === "pending_transfer"
    ) {
      return acc + entry.netToVenueCents;
    }
    return acc;
  }, 0);
}
