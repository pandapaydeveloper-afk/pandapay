import type { OrderItemType, OrderStatus, PaymentMode } from "@/types/domain";

export interface OrderItemSnapshotInput {
  itemType: OrderItemType;
  itemRefId: string;
  snapshotName: string;
  unitPriceCents: number;
  quantityPurchased: number;
  eventDateSnapshot: string | null;
  entryWindowSnapshot: string | null;
}

export interface OrderDraftSummary {
  venueId: string;
  buyerId: string;
  paymentModeSnapshot: PaymentMode;
  ticketItems: readonly OrderItemSnapshotInput[];
  productItems: readonly OrderItemSnapshotInput[];
  grossAmountCents: number;
  status: OrderStatus;
}

/**
 * Separa los ítems de una orden en Entradas y Consumiciones y valida el bruto total.
 */
export function groupOrderItemsBySection(
  items: readonly OrderItemSnapshotInput[],
): {
  tickets: OrderItemSnapshotInput[];
  consumptions: OrderItemSnapshotInput[];
  grossAmountCents: number;
} {
  const tickets: OrderItemSnapshotInput[] = [];
  const consumptions: OrderItemSnapshotInput[] = [];
  let grossAmountCents = 0;

  for (const item of items) {
    if (item.quantityPurchased <= 0 || item.unitPriceCents < 0) {
      throw new Error("Cantidad o precio unitario inválido en la orden.");
    }
    if (item.itemType === "ticket") {
      if (!item.eventDateSnapshot) {
        throw new Error("Toda entrada debe especificar su fecha válida (event_date_snapshot).");
      }
      tickets.push(item);
    } else {
      consumptions.push(item);
    }
    grossAmountCents += item.unitPriceCents * item.quantityPurchased;
  }

  return { tickets, consumptions, grossAmountCents };
}
