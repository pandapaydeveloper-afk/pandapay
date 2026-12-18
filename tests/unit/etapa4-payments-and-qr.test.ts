import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  deriveDeterministicQrToken,
  hashQrToken,
  parseQrRawToken,
  verifyQrTokenHash,
} from "@/lib/security/qr-token";
import {
  decryptMpOAuthPayload,
  encryptMpOAuthPayload,
  reconcileMercadoPagoPayment,
  verifyMercadoPagoWebhookSignature,
} from "@/modules/payments/mercadopago";

describe("Etapa 4 — Tokens QR determinísticos, firma MP y conciliación dual", () => {
  it("deriva tokens QR determinísticos únicos por unidad sin persistir secretos", () => {
    const secret = "test-qr-signing-secret-at-least-32-chars";
    const t1 = deriveDeterministicQrToken(
      { qrPassId: "qr-1", orderItemId: "item-1", unitIndex: 1 },
      secret,
    );
    const t1Repeat = deriveDeterministicQrToken(
      { qrPassId: "qr-1", orderItemId: "item-1", unitIndex: 1 },
      secret,
    );
    const t2 = deriveDeterministicQrToken(
      { qrPassId: "qr-2", orderItemId: "item-1", unitIndex: 2 },
      secret,
    );

    expect(t1.rawToken).toBe(t1Repeat.rawToken);
    expect(t1.tokenHash).toBe(hashQrToken(t1.rawToken));
    expect(t1.rawToken).not.toBe(t2.rawToken);
    expect(verifyQrTokenHash(t1.rawToken, t1.tokenHash)).toBe(true);
    expect(parseQrRawToken(t1.rawToken)?.qrPassId).toBe("qr-1");
    expect(parseQrRawToken("invalido")).toBeNull();
  });

  it("verifica la firma x-signature de webhooks de Mercado Pago", () => {
    const secret = "mp-webhook-secret-demo";
    const dataId = "987654321";
    const reqId = "req-abc-123";
    const ts = "1700000000";
    const manifest = `id:${dataId};request-id:${reqId};ts:${ts};`;
    const sig = createHmac("sha256", secret).update(manifest).digest("hex");

    expect(
      verifyMercadoPagoWebhookSignature({
        xSignature: `ts=${ts},v1=${sig}`,
        xRequestId: reqId,
        dataId,
        secret,
      }),
    ).toBe(true);

    expect(
      verifyMercadoPagoWebhookSignature({
        xSignature: `ts=${ts},v1=${sig}`,
        xRequestId: reqId,
        dataId: "tampered-id",
        secret,
      }),
    ).toBe(false);
  });

  it("separa los cálculos financieros entre Cobro Centralizado y Split Payments 1:N", () => {
    // Cobro Centralizado: 0% PandaPay, arancel MP descontado al boliche
    const centralized = reconcileMercadoPagoPayment("centralized", {
      id: 111,
      status: "approved",
      transaction_amount: 10000,
      fee_details: [{ type: "mercadopago_fee", amount: 450 }],
      charges_details: [{ type: "tax", amounts: { original: 150 } }],
      transaction_details: { net_received_amount: 9400 },
    });

    expect(centralized.platformFeeCents).toBe(0);
    expect(centralized.grossCents).toBe(1000000);
    expect(centralized.mpFeeCents).toBe(45000);
    expect(centralized.mpChargesCents).toBe(15000);
    expect(centralized.netToVenueCents).toBe(940000);

    // Split Payments 1:N: separa application_fee (PandaPay) de mercadopago_fee
    const split = reconcileMercadoPagoPayment("split", {
      id: 222,
      status: "approved",
      transaction_amount: 10000,
      fee_details: [
        { type: "application_fee", amount: 500 },
        { type: "mercadopago_fee", amount: 450 },
      ],
      transaction_details: { net_received_amount: 9050 },
    });

    expect(split.platformFeeCents).toBe(50000);
    expect(split.mpFeeCents).toBe(45000);
    expect(split.netToVenueCents).toBe(905000);
  });

  it("cifra y descifra credenciales OAuth de Mercado Pago con AES-256-GCM", () => {
    const prevSecret = process.env.QR_SIGNING_SECRET;
    process.env.QR_SIGNING_SECRET = "test-oauth-encryption-key-32-bytes!";
    try {
      const cipher = encryptMpOAuthPayload({
        access_token: "TEST-MP-TOKEN",
        user_id: 12345,
      });
      expect(cipher).not.toContain("TEST-MP-TOKEN");
      const plain = decryptMpOAuthPayload(cipher);
      expect(plain.access_token).toBe("TEST-MP-TOKEN");
      expect(plain.user_id).toBe(12345);
    } finally {
      if (prevSecret === undefined) delete process.env.QR_SIGNING_SECRET;
      else process.env.QR_SIGNING_SECRET = prevSecret;
    }
  });
});
