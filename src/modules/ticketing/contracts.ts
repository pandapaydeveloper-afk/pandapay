import type { EventReleaseMode, EventStatus } from "@/types/domain";

export interface EventTemplateDTO {
  id: string;
  venueId: string;
  name: string;
  dayOfWeek: number;
  releaseMode: EventReleaseMode;
  advanceDays: number;
  defaultDoorsOpenTime: string;
  defaultDoorsCloseTime: string;
  isActive: boolean;
}

export interface EventDTO {
  id: string;
  venueId: string;
  templateId: string | null;
  title: string;
  eventDate: string;
  doorsOpenAt: string;
  doorsCloseAt: string;
  status: EventStatus;
}

export interface PresaleBatchAvailability {
  batchId: string;
  ticketTypeId: string;
  venueId: string;
  priceCents: number;
  stockTotal: number;
  stockReserved: number;
  stockSold: number;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
}

/**
 * Calcula cupo disponible respetando la regla stock_reserved + stock_sold <= stock_total.
 */
export function getAvailablePresaleStock(batch: PresaleBatchAvailability): number {
  return Math.max(0, batch.stockTotal - batch.stockReserved - batch.stockSold);
}
