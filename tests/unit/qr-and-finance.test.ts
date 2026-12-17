import { describe, expect, it } from "vitest";
import { groupOrderItemsBySection } from "@/modules/orders/contracts";
import {
  buildCommercialWhatsappHref,
  evaluatePaymentModeChangeRequest,
} from "@/modules/payments/modalities";
import { planIndividualQrPasses } from "@/modules/qr/planner";
import { calculatePendingCentralizedBalanceCents } from "@/modules/settlements/contracts";

describe("Invariantes de QR individuales por unidad y arquitectura financiera", () => {
  it("genera exactamente un QR individual por cada unidad comprada (3 entradas = 3 QR, 5 tragos = 5 QR)", () => {
    const ticketPasses = planIndividualQrPasses({
      id: "item-ticket-1",
      orderId: "order-1",
      venueId: "venue-1",
      buyerId: "buyer-1",
      itemType: "ticket",
      snapshotName: "Entrada General",
      quantityPurchased: 3,
      eventDateSnapshot: "2026-12-20",
      entryWindowSnapshot: "23:30 - 02:30",
    });

    expect(ticketPasses).toHaveLength(3);
    expect(ticketPasses.map((p) => p.unitIndex)).toEqual([1, 2, 3]);
    expect(ticketPasses.every((p) => p.totalUnitsInItem === 3)).toBe(true);
    expect(ticketPasses.every((p) => p.passType === "ticket")).toBe(true);

    const drinkPasses = planIndividualQrPasses({
      id: "item-drink-1",
      orderId: "order-1",
      venueId: "venue-1",
      buyerId: "buyer-1",
      itemType: "product",
      snapshotName: "Fernet con Coca",
      quantityPurchased: 5,
      eventDateSnapshot: null,
      entryWindowSnapshot: null,
    });

    expect(drinkPasses).toHaveLength(5);
    expect(drinkPasses.map((p) => p.unitIndex)).toEqual([1, 2, 3, 4, 5]);
    expect(drinkPasses.every((p) => p.totalUnitsInItem === 5)).toBe(true);
    expect(drinkPasses.every((p) => p.passType === "consumption")).toBe(true);
  });

  it("separa órdenes mixtas en Entradas y Consumiciones y exige fecha en entradas", () => {
    const grouped = groupOrderItemsBySection([
      {
        itemType: "ticket",
        itemRefId: "batch-1",
        snapshotName: "VIP",
        unitPriceCents: 1500000,
        quantityPurchased: 2,
        eventDateSnapshot: "2026-12-20",
        entryWindowSnapshot: "23:30 - 02:00",
      },
      {
        itemType: "product",
        itemRefId: "prod-1",
        snapshotName: "Gin Tonic",
        unitPriceCents: 900000,
        quantityPurchased: 3,
        eventDateSnapshot: null,
        entryWindowSnapshot: null,
      },
    ]);

    expect(grouped.tickets).toHaveLength(1);
    expect(grouped.consumptions).toHaveLength(1);
    expect(grouped.grossAmountCents).toBe(5700000);
  });

  it("impide solicitar cambios a modalidades no habilitadas o con solicitud pendiente", () => {
    expect(
      evaluatePaymentModeChangeRequest(
        { active_mode: "centralized", split_enabled: false, centralized_enabled: true },
        "split",
        false,
      ).allowed,
    ).toBe(false);

    expect(
      evaluatePaymentModeChangeRequest(
        { active_mode: "centralized", split_enabled: true, centralized_enabled: true },
        "split",
        true,
      ).allowed,
    ).toBe(false);

    expect(
      evaluatePaymentModeChangeRequest(
        { active_mode: "centralized", split_enabled: true, centralized_enabled: true },
        "split",
        false,
      ).allowed,
    ).toBe(true);
  });

  it("calcula el saldo pendiente únicamente sobre movimientos centralizados pendientes", () => {
    const pending = calculatePendingCentralizedBalanceCents([
      {
        id: "l1",
        venueId: "v1",
        orderId: "o1",
        payoutId: null,
        paymentMode: "split",
        entryType: "sale_credit",
        grossCents: 10000,
        mpFeeCents: 500,
        mpChargesCents: 0,
        platformFeeCents: 500,
        netToVenueCents: 9000,
        settlementStatus: "settled_via_split",
        createdAt: "",
      },
      {
        id: "l2",
        venueId: "v1",
        orderId: "o2",
        payoutId: null,
        paymentMode: "centralized",
        entryType: "sale_credit",
        grossCents: 10000,
        mpFeeCents: 450,
        mpChargesCents: 0,
        platformFeeCents: 0,
        netToVenueCents: 9550,
        settlementStatus: "pending_transfer",
        createdAt: "",
      },
    ]);

    expect(pending).toBe(9550);
  });

  it("construye enlace de WhatsApp solo cuando existe número configurado", () => {
    expect(buildCommercialWhatsappHref(null, "Club Neon")).toBeNull();
    expect(buildCommercialWhatsappHref("123", "Club Neon")).toBeNull();
    expect(
      buildCommercialWhatsappHref("5491155551234", "Club Neon", "NEON01"),
    ).toContain("https://wa.me/5491155551234?text=");
  });
});
