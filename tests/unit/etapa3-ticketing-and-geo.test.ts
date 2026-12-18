import { describe, expect, it } from "vitest";
import { formatDistanceMeters, toPostGisPoint } from "@/lib/geo/format";
import {
  buildEventTimestampsFromDate,
  generateUpcomingTemplateDates,
  selectActivePresaleBatch,
} from "@/modules/ticketing/recurrence";

describe("Etapa 3 — Geolocalización, recurrencia de eventos y tandas de preventa", () => {
  it("formatea distancias en metros/kilómetros y genera puntos PostGIS válidos", () => {
    expect(formatDistanceMeters(348.7)).toBe("349 m");
    expect(formatDistanceMeters(1240)).toBe("1.2 km");
    expect(formatDistanceMeters(null)).toBeNull();

    expect(toPostGisPoint(-34.5885, -58.4316)).toBe(
      "SRID=4326;POINT(-58.4316 -34.5885)",
    );
    expect(() => toPostGisPoint(120, -58)).toThrow();
  });

  it("genera fechas futuras para noches recurrentes en modo semanal y anticipado", () => {
    // 2026-12-17 es Jueves (getUTCDay() === 4)
    const ref = new Date("2026-12-17T12:00:00Z");

    // Sábado = 6
    const weekly = generateUpcomingTemplateDates(6, "weekly", 30, ref);
    expect(weekly).toEqual(["2026-12-19"]);

    const advance = generateUpcomingTemplateDates(6, "advance", 21, ref);
    expect(advance).toEqual(["2026-12-19", "2026-12-26", "2027-01-02"]);
  });

  it("calcula horarios nocturnos que cruzan medianoche sumando un día al cierre", () => {
    const { doorsOpenAt, doorsCloseAt } = buildEventTimestampsFromDate(
      "2026-12-19",
      "23:30",
      "05:00",
    );
    expect(Date.parse(doorsCloseAt)).toBeGreaterThan(Date.parse(doorsOpenAt));
    const hoursDiff =
      (Date.parse(doorsCloseAt) - Date.parse(doorsOpenAt)) / 3600000;
    expect(hoursDiff).toBeCloseTo(5.5, 2);
  });

  it("selecciona la tanda de preventa activa con menor batchOrder y cupo disponible", () => {
    const now = Date.parse("2026-12-18T12:00:00Z");
    const picked = selectActivePresaleBatch(
      [
        {
          batchId: "b1",
          ticketTypeId: "tt1",
          venueId: "v1",
          batchOrder: 1,
          priceCents: 1000000,
          stockTotal: 50,
          stockReserved: 0,
          stockSold: 50, // Agotada
          startsAt: "2026-12-01T00:00:00Z",
          endsAt: "2026-12-25T00:00:00Z",
          isActive: true,
        },
        {
          batchId: "b2",
          ticketTypeId: "tt1",
          venueId: "v1",
          batchOrder: 2,
          priceCents: 1200000,
          stockTotal: 50,
          stockReserved: 10,
          stockSold: 20, // 20 libres
          startsAt: "2026-12-01T00:00:00Z",
          endsAt: "2026-12-25T00:00:00Z",
          isActive: true,
        },
      ],
      now,
    );

    expect(picked?.batchId).toBe("b2");
  });
});
