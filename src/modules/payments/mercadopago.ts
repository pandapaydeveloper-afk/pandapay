import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { ReconciledMercadoPagoAmounts } from "@/modules/settlements/contracts";
import type { PaymentMode } from "@/types/domain";

export interface MercadoPagoFeeItem {
  type?: string;
  amount?: number;
  fee_payer?: string;
}

export interface MercadoPagoChargeItem {
  type?: string;
  amounts?: { original?: number; refunded?: number };
}

export interface MercadoPagoPaymentResource {
  id: number | string;
  status: string;
  status_detail?: string;
  external_reference?: string | null;
  transaction_amount?: number;
  collector_id?: number | string;
  fee_details?: MercadoPagoFeeItem[];
  charges_details?: MercadoPagoChargeItem[];
  transaction_details?: {
    net_received_amount?: number;
    total_paid_amount?: number;
  };
}

function toCents(amount: number | undefined | null): number {
  if (typeof amount !== "number" || !Number.isFinite(amount)) return 0;
  return Math.max(0, Math.round(amount * 100));
}

/**
 * Verifica la firma `x-signature` de los webhooks de Mercado Pago (`ts=...,v1=...`).
 */
export function verifyMercadoPagoWebhookSignature(params: {
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string;
  secret: string;
}): boolean {
  if (!params.xSignature || !params.dataId || !params.secret) return false;

  const parts = Object.fromEntries(
    params.xSignature.split(",").map((segment) => {
      const [k, v] = segment.split("=", 2);
      return [k?.trim() ?? "", v?.trim() ?? ""];
    }),
  );

  const ts = parts.ts;
  const v1 = parts.v1;
  if (!ts || !v1) return false;

  const manifest = `id:${params.dataId};request-id:${params.xRequestId ?? ""};ts:${ts};`;
  const expected = createHmac("sha256", params.secret)
    .update(manifest, "utf8")
    .digest("hex");

  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(v1, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Estrategia de conciliación financiera separada por modalidad.
 * No asume que Mercado Pago aplique ni impute los aranceles igual en Split 1:N
 * que en Cobro Centralizado; registra los importes reales informados por Mercado Pago.
 */
export function reconcileMercadoPagoPayment(
  mode: PaymentMode,
  payment: MercadoPagoPaymentResource,
): ReconciledMercadoPagoAmounts {
  const grossCents = toCents(payment.transaction_amount);
  const feeDetails = payment.fee_details ?? [];
  const chargesDetails = payment.charges_details ?? [];

  const mpChargesCents = chargesDetails.reduce(
    (acc, ch) => acc + toCents(ch.amounts?.original),
    0,
  );

  if (mode === "centralized") {
    // Cobro Centralizado: comisión propia de PandaPay = 0 %
    // Todos los aranceles reales de procesamiento MP se descuentan del neto del boliche.
    const mpFeeCents = feeDetails.reduce(
      (acc, f) => acc + toCents(f.amount),
      0,
    );

    const netFromMp =
      typeof payment.transaction_details?.net_received_amount === "number"
        ? toCents(payment.transaction_details.net_received_amount)
        : Math.max(0, grossCents - mpFeeCents - mpChargesCents);

    return {
      paymentMode: "centralized",
      grossCents,
      mpFeeCents,
      mpChargesCents,
      platformFeeCents: 0,
      netToVenueCents: netFromMp,
      rawSnapshot: payment as unknown as Record<string, unknown>,
    };
  }

  // Split Payments 1:N:
  // Separar explícitamente el fee de aplicación/marketplace de PandaPay de los aranceles propios de MP.
  let platformFeeCents = 0;
  let mpFeeCents = 0;

  for (const fee of feeDetails) {
    const cents = toCents(fee.amount);
    if (fee.type === "application_fee" || fee.type === "marketplace_fee") {
      platformFeeCents += cents;
    } else {
      mpFeeCents += cents;
    }
  }

  const netFromMp =
    typeof payment.transaction_details?.net_received_amount === "number"
      ? toCents(payment.transaction_details.net_received_amount)
      : Math.max(0, grossCents - mpFeeCents - mpChargesCents - platformFeeCents);

  return {
    paymentMode: "split",
    grossCents,
    mpFeeCents,
    mpChargesCents,
    platformFeeCents,
    netToVenueCents: netFromMp,
    rawSnapshot: payment as unknown as Record<string, unknown>,
  };
}

function getOAuthEncryptionKey(): Buffer {
  const raw =
    process.env.MP_CLIENT_SECRET ||
    process.env.QR_SIGNING_SECRET ||
    "";
  if (!raw || raw.length < 16) {
    throw new Error(
      "Se requiere MP_CLIENT_SECRET o QR_SIGNING_SECRET para cifrar credenciales OAuth.",
    );
  }
  return createHash("sha256").update(raw, "utf8").digest();
}

export function encryptMpOAuthPayload(payload: Record<string, unknown>): string {
  const key = getOAuthEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const json = JSON.stringify(payload);
  const encrypted = Buffer.concat([cipher.update(json, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}.${tag.toString("base64")}.${encrypted.toString("base64")}`;
}

export function decryptMpOAuthPayload(
  ciphertext: string,
): Record<string, unknown> {
  const parts = ciphertext.split(".");
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new Error("Formato de credenciales cifradas inválido.");
  }
  const key = getOAuthEncryptionKey();
  const iv = Buffer.from(parts[0], "base64");
  const tag = Buffer.from(parts[1], "base64");
  const data = Buffer.from(parts[2], "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
  return JSON.parse(decrypted.toString("utf8")) as Record<string, unknown>;
}

/**
 * Crea una preferencia de pago en Mercado Pago.
 */
export async function createMercadoPagoPreference(params: {
  accessToken: string;
  orderId: string;
  venueName: string;
  items: {
    title: string;
    quantity: number;
    unitPricePesos: number;
    pictureUrl?: string;
  }[];
  marketplaceFeePesos?: number;
  appUrl: string;
  backUrlsBaseUrl?: string;
}): Promise<{ id: string; initPoint: string; sandboxInitPoint: string }> {
  const cleanAppUrl = params.appUrl.replace(/\/+$/, "");
  const backBase = (params.backUrlsBaseUrl || cleanAppUrl).replace(/\/+$/, "");
  const defaultBrandLogo = `${cleanAppUrl}/brand/logo-app-icon.png`;

  const body: Record<string, unknown> = {
    items: params.items.map((item) => ({
      title: `${item.title} — ${params.venueName}`,
      quantity: item.quantity,
      currency_id: "ARS",
      unit_price: item.unitPricePesos,
      picture_url: item.pictureUrl || defaultBrandLogo,
    })),
    external_reference: params.orderId,
    notification_url: `${cleanAppUrl}/api/webhooks/mercadopago`,
    back_urls: {
      success: `${backBase}/checkout/resultado?status=success&orderId=${params.orderId}`,
      pending: `${backBase}/checkout/resultado?status=pending&orderId=${params.orderId}`,
      failure: `${backBase}/checkout/resultado?status=failure&orderId=${params.orderId}`,
    },
    statement_descriptor: "PANDAPAY",
  };

  if (backBase.startsWith("https://")) {
    body.auto_return = "approved";
  }

  if (params.marketplaceFeePesos && params.marketplaceFeePesos > 0) {
    body.marketplace_fee = params.marketplaceFeePesos;
  }

  const res = await fetch("https://api.mercadopago.com/checkout/preferences", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Mercado Pago rechazó la preferencia: ${errText}`);
  }

  const data = (await res.json()) as {
    id: string;
    init_point: string;
    sandbox_init_point: string;
  };

  return {
    id: data.id,
    initPoint: data.init_point,
    sandboxInitPoint: data.sandbox_init_point,
  };
}

/**
 * Consulta los datos reales del pago directamente en la API de Mercado Pago.
 */
export async function fetchMercadoPagoPayment(
  paymentId: string,
  accessToken: string,
): Promise<MercadoPagoPaymentResource> {
  const res = await fetch(
    `https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      cache: "no-store",
    },
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`No se pudo consultar el pago ${paymentId} en MP: ${errText}`);
  }

  return (await res.json()) as MercadoPagoPaymentResource;
}

/**
 * Busca pagos en Mercado Pago asociados a una orden (external_reference),
 * útil para conciliar al instante cuando el cliente vuelve del checkout antes del webhook.
 */
export async function searchMercadoPagoPaymentsByOrder(
  orderId: string,
  accessToken: string,
): Promise<MercadoPagoPaymentResource[]> {
  const url = `https://api.mercadopago.com/v1/payments/search?external_reference=${encodeURIComponent(orderId)}&sort=date_created&criteria=desc&limit=5`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    cache: "no-store",
  });

  if (!res.ok) {
    return [];
  }

  const data = (await res.json()) as {
    results?: MercadoPagoPaymentResource[];
  };
  return data.results ?? [];
}
