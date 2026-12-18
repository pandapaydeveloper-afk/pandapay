import { getAvailablePresaleStock, type PresaleBatchAvailability } from "@/modules/ticketing/contracts";
import type { EventReleaseMode } from "@/types/domain";

export interface DefaultTierConfig {
  ticketTypeName: string;
  totalCapacity: number;
  entryOffsetEndHours?: number;
  batchName: string;
  priceCents: number;
  batchStock: number;
}

function formatDateIso(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Calcula las próximas fechas concretas (YYYY-MM-DD) para una plantilla recurrente.
 * - weekly: próxima fecha coincidente dentro de los siguientes 7 días.
 * - advance: todas las fechas coincidentes dentro de advanceDays (1..180).
 */
export function generateUpcomingTemplateDates(
  dayOfWeek: number,
  releaseMode: EventReleaseMode,
  advanceDays: number,
  fromDate: Date = new Date(),
): string[] {
  if (!Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) {
    throw new Error("dayOfWeek debe estar entre 0 (Domingo) y 6 (Sábado).");
  }

  const clampedAdvance = Math.min(Math.max(advanceDays, 1), 180);
  const horizonDays = releaseMode === "weekly" ? 7 : clampedAdvance;

  const baseUtc = new Date(
    Date.UTC(
      fromDate.getUTCFullYear(),
      fromDate.getUTCMonth(),
      fromDate.getUTCDate(),
    ),
  );

  const dates: string[] = [];
  for (let offset = 0; offset <= horizonDays; offset += 1) {
    const candidate = new Date(baseUtc.getTime() + offset * 86400000);
    if (candidate.getUTCDay() === dayOfWeek) {
      dates.push(formatDateIso(candidate));
      if (releaseMode === "weekly") {
        break;
      }
    }
  }
  return dates;
}

/**
 * Construye timestamps ISO de apertura y cierre contemplando horarios nocturnos
 * que cruzan la medianoche (ej. 23:30 a 05:00 del día siguiente).
 */
export function buildEventTimestampsFromDate(
  eventDateStr: string,
  doorsOpenTime: string,
  doorsCloseTime: string,
  tzOffset = "-03:00",
): { doorsOpenAt: string; doorsCloseAt: string } {
  const openHm = doorsOpenTime.slice(0, 5);
  const closeHm = doorsCloseTime.slice(0, 5);

  const openDate = new Date(`${eventDateStr}T${openHm}:00${tzOffset}`);
  let closeDate = new Date(`${eventDateStr}T${closeHm}:00${tzOffset}`);

  if (Number.isNaN(openDate.getTime()) || Number.isNaN(closeDate.getTime())) {
    throw new Error("Fecha u horario inválido para el evento.");
  }

  if (closeDate.getTime() <= openDate.getTime()) {
    closeDate = new Date(closeDate.getTime() + 24 * 60 * 60 * 1000);
  }

  return {
    doorsOpenAt: openDate.toISOString(),
    doorsCloseAt: closeDate.toISOString(),
  };
}

/**
 * Selecciona la tanda de preventa activa en este momento con cupo disponible.
 */
export function selectActivePresaleBatch<T extends PresaleBatchAvailability & { batchOrder: number }>(
  batches: readonly T[],
  nowMs: number = Date.now(),
): T | null {
  const sorted = [...batches].sort((a, b) => a.batchOrder - b.batchOrder);
  for (const batch of sorted) {
    if (!batch.isActive) continue;
    const starts = Date.parse(batch.startsAt);
    const ends = Date.parse(batch.endsAt);
    if (nowMs < starts || nowMs > ends) continue;
    if (getAvailablePresaleStock(batch) > 0) {
      return batch;
    }
  }
  return null;
}

export function formatMoneyArsFromCents(cents: number): string {
  const pesos = Math.round(cents / 100);
  return `$${pesos.toLocaleString("es-AR")}`;
}
