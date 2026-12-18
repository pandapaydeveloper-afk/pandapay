import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildVenueLedgerCsv,
  evaluateSla24hStatus,
  summarizeVenueFinance,
  type VenueLedgerEntryDTO,
  type VenuePayoutDTO,
} from "@/modules/settlements/contracts";

describe("Etapa 5 — Finanzas separadas, SLA 24 h, CSV y PWA offline", () => {
  it("consolida Split 1:N y Cobro Centralizado por separado sin mezclar totales ni duplicar débitos de payout", () => {
    const entries: VenueLedgerEntryDTO[] = [
      {
        id: "e1",
        venueId: "v1",
        orderId: "o1",
        payoutId: null,
        paymentMode: "split",
        entryType: "sale_credit",
        grossCents: 100_000,
        mpFeeCents: 4_500,
        mpChargesCents: 500,
        platformFeeCents: 5_000,
        netToVenueCents: 90_000,
        settlementStatus: "settled_via_split",
        createdAt: "2026-12-18T01:00:00.000Z",
      },
      {
        id: "e2",
        venueId: "v1",
        orderId: "o2",
        payoutId: null,
        paymentMode: "centralized",
        entryType: "sale_credit",
        grossCents: 80_000,
        mpFeeCents: 3_200,
        mpChargesCents: 0,
        platformFeeCents: 0,
        netToVenueCents: 76_800,
        settlementStatus: "pending_transfer",
        createdAt: "2026-12-18T02:00:00.000Z",
      },
      {
        id: "e3",
        venueId: "v1",
        orderId: "o3",
        payoutId: "p1",
        paymentMode: "centralized",
        entryType: "sale_credit",
        grossCents: 50_000,
        mpFeeCents: 2_000,
        mpChargesCents: 0,
        platformFeeCents: 0,
        netToVenueCents: 48_000,
        settlementStatus: "transferred",
        createdAt: "2026-12-17T03:00:00.000Z",
      },
      {
        id: "e4",
        venueId: "v1",
        orderId: null,
        payoutId: "p1",
        paymentMode: "centralized",
        entryType: "payout_debit",
        grossCents: 0,
        mpFeeCents: 0,
        mpChargesCents: 0,
        platformFeeCents: 0,
        netToVenueCents: -48_000,
        settlementStatus: "transferred",
        createdAt: "2026-12-17T18:00:00.000Z",
      },
    ];

    const payouts: VenuePayoutDTO[] = [
      {
        id: "p1",
        venueId: "v1",
        totalTransferredCents: 48_000,
        coveredFrom: "2026-12-17T03:00:00.000Z",
        coveredTo: "2026-12-17T03:00:00.000Z",
        transferReference: "TRF-001",
        receiptUrl: "venues/v1/payouts/rec.pdf",
        status: "completed",
        transferredAt: "2026-12-17T18:00:00.000Z",
      },
    ];

    const summary = summarizeVenueFinance(entries, payouts);

    expect(summary.totalSalesCount).toBe(3);
    expect(summary.totalGrossCents).toBe(230_000);
    expect(summary.totalMpFeeCents).toBe(9_700);
    expect(summary.totalMpChargesCents).toBe(500);
    expect(summary.totalPlatformFeeCents).toBe(5_000);
    expect(summary.totalNetToVenueCents).toBe(214_800);

    expect(summary.split.salesCount).toBe(1);
    expect(summary.split.platformFeeCents).toBe(5_000);
    expect(summary.split.netToVenueCents).toBe(90_000);

    expect(summary.centralized.salesCount).toBe(2);
    expect(summary.centralized.platformFeeCents).toBe(0);
    expect(summary.centralized.netToVenueCents).toBe(124_800);
    expect(summary.pendingCentralizedCents).toBe(76_800);
    expect(summary.pendingCentralizedCount).toBe(1);
    expect(summary.oldestPendingAt).toBe("2026-12-18T02:00:00.000Z");
    expect(summary.totalTransferredCents).toBe(48_000);
  });

  it("evalúa correctamente los umbrales de SLA de 24 horas", () => {
    const now = new Date("2026-12-18T12:00:00.000Z").getTime();

    expect(evaluateSla24hStatus(null, now)).toEqual({
      state: "none",
      hoursElapsed: 0,
    });
    expect(evaluateSla24hStatus("2026-12-18T06:00:00.000Z", now).state).toBe(
      "on_time",
    );
    expect(evaluateSla24hStatus("2026-12-17T16:00:00.000Z", now).state).toBe(
      "warning",
    );
    expect(evaluateSla24hStatus("2026-12-17T10:00:00.000Z", now).state).toBe(
      "overdue",
    );
  });

  it("genera CSV financiero válido con importes reales en pesos", () => {
    const csv = buildVenueLedgerCsv([
      {
        id: "e1",
        venueId: "v1",
        orderId: "ord-123",
        payoutId: null,
        paymentMode: "centralized",
        entryType: "sale_credit",
        grossCents: 15_000,
        mpFeeCents: 600,
        mpChargesCents: 150,
        platformFeeCents: 0,
        netToVenueCents: 14_250,
        settlementStatus: "pending_transfer",
        createdAt: "2026-12-18T03:00:00.000Z",
      },
    ]);

    const lines = csv.split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("ComisionPandaPay_ARS");
    expect(lines[1]).toContain("ord-123,150.00,6.00,1.50,0.00,142.50");
  });

  it("asegura aislamiento en el Service Worker PWA y atomicidad en la migración de liquidaciones", () => {
    const swSource = readFileSync(
      path.resolve(process.cwd(), "public/sw.js"),
      "utf8",
    );
    expect(swSource).toContain("/mis-qr");
    expect(swSource).toContain("/api/client/my-qrs");
    expect(swSource).toContain("/admin");
    expect(swSource).toContain("/superadmin");
    expect(swSource).toContain("/api/webhooks");

    const sqlSource = readFileSync(
      path.resolve(
        process.cwd(),
        "supabase/migrations/0012_settlements_payout_rpc.sql",
      ),
      "utf8",
    );
    expect(sqlSource).toContain("register_centralized_payout");
    expect(sqlSource).toContain("FOR UPDATE");
    expect(sqlSource).toContain("TO service_role");

    const payoutApi = readFileSync(
      path.resolve(process.cwd(), "src/app/api/superadmin/payouts/route.ts"),
      "utf8",
    );
    expect(payoutApi).toContain("requireSuperadminApi");

    const receiptApi = readFileSync(
      path.resolve(process.cwd(), "src/app/api/settlements/receipt/route.ts"),
      "utf8",
    );
    expect(receiptApi).toContain("isSuperadminActor");
    expect(receiptApi).toContain("hasVenuePermission");
  });
});
