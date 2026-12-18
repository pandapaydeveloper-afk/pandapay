import type { TicketTierCategory } from "@/types/domain";

export const QR_UNLOCK_MINUTES_BEFORE_EVENT = 30;

export const TIER_CATEGORY_LABELS: Record<TicketTierCategory, string> = {
  general: "General",
  vip: "VIP",
};

/**
 * Calcula el timestamp ISO en que se desbloquea el QR de una entrada
 * (exactamente 30 minutos antes del inicio del evento).
 */
export function computeTicketUnlockAt(doorsOpenAtIso: string): Date | null {
  const startMs = Date.parse(doorsOpenAtIso);
  if (!Number.isFinite(startMs)) return null;
  return new Date(startMs - QR_UNLOCK_MINUTES_BEFORE_EVENT * 60 * 1000);
}

/**
 * Indica si el QR de una entrada ya alcanzó la ventana de desbloqueo (30 min antes).
 */
export function isTicketQrUnlocked(
  doorsOpenAtIso: string | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!doorsOpenAtIso) return true;
  const unlockAt = computeTicketUnlockAt(doorsOpenAtIso);
  if (!unlockAt) return true;
  return nowMs >= unlockAt.getTime();
}

/**
 * Calcula el cupo restante efectivo de un tipo de entrada (General o VIP),
 * considerando la suma de unidades reservadas + vendidas en todas sus tandas.
 */
export function computeTierRemainingCapacity(
  totalCapacity: number,
  batches: Array<{ stock_reserved: number; stock_sold: number }>,
): number {
  const used = batches.reduce(
    (sum, b) => sum + (b.stock_reserved ?? 0) + (b.stock_sold ?? 0),
    0,
  );
  return Math.max(0, totalCapacity - used);
}
