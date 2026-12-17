import type { OrderItemType, QrPassType } from "@/types/domain";

export interface PlannedQrPass {
  orderId: string;
  orderItemId: string;
  venueId: string;
  buyerId: string;
  passType: QrPassType;
  unitIndex: number;
  totalUnitsInItem: number;
  labelSnapshot: string;
  eventDateSnapshot: string | null;
  entryWindowSnapshot: string | null;
}

export interface OrderItemForQrPlanning {
  id: string;
  orderId: string;
  venueId: string;
  buyerId: string;
  itemType: OrderItemType;
  snapshotName: string;
  quantityPurchased: number;
  eventDateSnapshot: string | null;
  entryWindowSnapshot: string | null;
}

/**
 * Planifica exactamente 1 QR individual por cada unidad comprada (1..quantityPurchased),
 * preservando invariantes de integridad antes de la persistencia transaccional futura.
 */
export function planIndividualQrPasses(
  item: OrderItemForQrPlanning,
): PlannedQrPass[] {
  if (!Number.isInteger(item.quantityPurchased) || item.quantityPurchased < 1) {
    throw new Error("quantityPurchased debe ser un entero positivo.");
  }

  const passType: QrPassType =
    item.itemType === "ticket" ? "ticket" : "consumption";

  const passes: PlannedQrPass[] = [];
  for (let unitIndex = 1; unitIndex <= item.quantityPurchased; unitIndex += 1) {
    passes.push({
      orderId: item.orderId,
      orderItemId: item.id,
      venueId: item.venueId,
      buyerId: item.buyerId,
      passType,
      unitIndex,
      totalUnitsInItem: item.quantityPurchased,
      labelSnapshot: `${item.snapshotName} (${unitIndex} de ${item.quantityPurchased})`,
      eventDateSnapshot: item.eventDateSnapshot,
      entryWindowSnapshot: item.entryWindowSnapshot,
    });
  }

  return passes;
}
