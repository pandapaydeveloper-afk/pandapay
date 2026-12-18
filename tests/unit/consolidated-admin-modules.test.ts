import { describe, expect, it } from "vitest";
import {
  calculateDiscountedPriceCents,
  getRemainingPresaleUnits,
  isProductPresaleActive,
  pickBestActivePresale,
} from "@/modules/catalog/presales";
import {
  computeTicketUnlockAt,
  computeTierRemainingCapacity,
  isTicketQrUnlocked,
} from "@/modules/ticketing/tier-capacity";
import {
  doSchedulesOverlap,
  isVenueOpenAt,
} from "@/modules/venues/schedules";

describe("Módulo 2: Venta anticipada de consumiciones", () => {
  it("calcula correctamente el descuento porcentual y respeta la ventana y límite de unidades", () => {
    expect(calculateDiscountedPriceCents(1000000, 15)).toBe(850000);
    expect(calculateDiscountedPriceCents(1250000, 20)).toBe(1000000);

    const now = Date.parse("2026-12-19T22:00:00Z");
    const activePromo = {
      id: "pr-1",
      product_id: "prod-1",
      discount_percent: 15,
      starts_at: "2026-12-19T18:00:00Z",
      ends_at: "2026-12-20T03:00:00Z",
      max_units: 50,
      units_reserved: 10,
      units_sold: 35,
      is_active: true,
    };

    expect(isProductPresaleActive(activePromo, now)).toBe(true);
    expect(getRemainingPresaleUnits(activePromo)).toBe(5);

    const exhaustedPromo = { ...activePromo, units_sold: 40 };
    expect(isProductPresaleActive(exhaustedPromo, now)).toBe(false);

    const best = pickBestActivePresale(
      [
        activePromo,
        { ...activePromo, id: "pr-2", discount_percent: 25 },
      ],
      "prod-1",
      now,
    );
    expect(best?.id).toBe("pr-2");
  });
});

describe("Módulo 3: Horarios fijos de apertura/cierre y solapamientos", () => {
  it("detecta solapamientos incluso al cruzar medianoche", () => {
    const fridayNight = {
      dayOfWeek: 5,
      openTime: "23:30",
      closeTime: "05:30",
      closesNextDay: true,
    };
    const saturdayEarlyMorningOverlap = {
      dayOfWeek: 6,
      openTime: "01:00",
      closeTime: "05:00",
      closesNextDay: false,
    };
    const saturdayNightValid = {
      dayOfWeek: 6,
      openTime: "23:30",
      closeTime: "05:30",
      closesNextDay: true,
    };

    expect(doSchedulesOverlap(fridayNight, saturdayEarlyMorningOverlap)).toBe(
      true,
    );
    expect(doSchedulesOverlap(fridayNight, saturdayNightValid)).toBe(false);
  });

  it("evalúa si el boliche está abierto en hora local Argentina (UTC-3)", () => {
    const saturdaySlot = [
      {
        dayOfWeek: 6,
        openTime: "01:00",
        closeTime: "05:00",
        closesNextDay: false,
        isActive: true,
      },
    ];

    // Sábado 02:30 hs AR === 05:30 hs UTC
    expect(
      isVenueOpenAt(saturdaySlot, new Date("2026-12-19T05:30:00Z")),
    ).toBe(true);

    // Sábado 18:00 hs AR === 21:00 hs UTC (cerrado)
    expect(
      isVenueOpenAt(saturdaySlot, new Date("2026-12-19T21:00:00Z")),
    ).toBe(false);
  });
});

describe("Módulo 4: Entradas General/VIP con cupo máximo y desbloqueo QR 30m antes", () => {
  it("frena cupo al alcanzar el máximo de la categoría entre todas sus tandas", () => {
    const remaining = computeTierRemainingCapacity(150, [
      { stock_reserved: 10, stock_sold: 90 },
      { stock_reserved: 5, stock_sold: 45 },
    ]);
    expect(remaining).toBe(0);

    const stillOpen = computeTierRemainingCapacity(150, [
      { stock_reserved: 10, stock_sold: 90 },
      { stock_reserved: 5, stock_sold: 20 },
    ]);
    expect(stillOpen).toBe(25);
  });

  it("mantiene bloqueado el QR hasta exactamente 30 minutos antes del evento", () => {
    const doorsOpen = "2026-12-20T04:00:00.000Z";
    const unlockAt = computeTicketUnlockAt(doorsOpen);
    expect(unlockAt?.toISOString()).toBe("2026-12-20T03:30:00.000Z");

    // 31 minutos antes -> bloqueado
    expect(
      isTicketQrUnlocked(
        doorsOpen,
        Date.parse("2026-12-20T03:29:00.000Z"),
      ),
    ).toBe(false);

    // 30 minutos antes -> desbloqueado
    expect(
      isTicketQrUnlocked(
        doorsOpen,
        Date.parse("2026-12-20T03:30:00.000Z"),
      ),
    ).toBe(true);
  });
});
