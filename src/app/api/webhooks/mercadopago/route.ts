import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { deriveDeterministicQrToken } from "@/lib/security/qr-token";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  decryptMpOAuthPayload,
  fetchMercadoPagoPayment,
  reconcileMercadoPagoPayment,
  verifyMercadoPagoWebhookSignature,
} from "@/modules/payments/mercadopago";
import type { PaymentMode } from "@/types/domain";

export async function POST(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  let body: {
    type?: string;
    topic?: string;
    data?: { id?: string | number };
    id?: string | number;
  };
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const topic = body.type ?? body.topic ?? searchParams.get("type") ?? searchParams.get("topic");
  const dataId = String(
    body.data?.id ?? body.id ?? searchParams.get("data.id") ?? searchParams.get("id") ?? "",
  ).trim();

  if (topic !== "payment" || !dataId) {
    return NextResponse.json({ received: true, ignored: true });
  }

  // Verificar firma HMAC cuando MP_WEBHOOK_SECRET está configurado
  const webhookSecret = process.env.MP_WEBHOOK_SECRET ?? "";
  if (webhookSecret) {
    const valid = verifyMercadoPagoWebhookSignature({
      xSignature: request.headers.get("x-signature"),
      xRequestId: request.headers.get("x-request-id"),
      dataId,
      secret: webhookSecret,
    });
    if (!valid) {
      return NextResponse.json(
        { error: "Firma de webhook Mercado Pago inválida." },
        { status: 401 },
      );
    }
  }

  const defaultMpToken = process.env.MP_ACCESS_TOKEN ?? "";
  if (!defaultMpToken) {
    return NextResponse.json(
      { error: "MP_ACCESS_TOKEN no configurado." },
      { status: 503 },
    );
  }

  const admin = createSupabaseAdminClient();

  // Primero consultar con token principal; si es Split con token de boliche, puede requerir token secundario
  let payment;
  try {
    payment = await fetchMercadoPagoPayment(dataId, defaultMpToken);
  } catch {
    return NextResponse.json(
      { error: "No se pudo verificar el pago en Mercado Pago." },
      { status: 502 },
    );
  }

  const orderId = payment.external_reference;
  if (!orderId) {
    return NextResponse.json({ received: true, ignored: true });
  }

  const { data: order } = await admin
    .from("orders")
    .select("id, venue_id, payment_mode_snapshot, status")
    .eq("id", orderId)
    .maybeSingle();

  if (!order) {
    return NextResponse.json({ received: true, unknownOrder: true });
  }

  if (order.status === "paid") {
    return NextResponse.json({ received: true, alreadyPaid: true });
  }

  if (payment.status !== "approved") {
    if (payment.status === "rejected" || payment.status === "cancelled") {
      await admin
        .from("orders")
        .update({ status: "failed", mp_payment_id: String(payment.id) })
        .eq("id", orderId)
        .eq("status", "pending");
    }
    return NextResponse.json({ received: true, paymentStatus: payment.status });
  }

  // Si es Split con cuenta secundaria y se requiere re-consulta con token OAuth del boliche:
  if (order.payment_mode_snapshot === "split") {
    const { data: paySettings } = await admin
      .from("venue_payment_settings")
      .select("mp_oauth_data_encrypted")
      .eq("venue_id", order.venue_id)
      .maybeSingle();

    if (paySettings?.mp_oauth_data_encrypted) {
      try {
        const oauth = decryptMpOAuthPayload(
          paySettings.mp_oauth_data_encrypted as string,
        );
        if (typeof oauth.access_token === "string") {
          payment = await fetchMercadoPagoPayment(dataId, oauth.access_token);
        }
      } catch {
        // Mantener consulta verificada previa si el token del vendedor no aplica
      }
    }
  }

  const reconciled = reconcileMercadoPagoPayment(
    order.payment_mode_snapshot as PaymentMode,
    payment,
  );

  // Obtener líneas de la orden para generar 1 QR individual por cada unidad comprada
  const { data: orderItems } = await admin
    .from("order_items")
    .select("id, quantity_purchased")
    .eq("order_id", orderId);

  const qrRows: {
    id: string;
    order_item_id: string;
    unit_index: number;
    token_hash: string;
  }[] = [];

  for (const item of orderItems ?? []) {
    const qty = item.quantity_purchased as number;
    for (let unitIndex = 1; unitIndex <= qty; unitIndex += 1) {
      const qrPassId = randomUUID();
      const { tokenHash } = deriveDeterministicQrToken({
        qrPassId,
        orderItemId: item.id as string,
        unitIndex,
      });
      qrRows.push({
        id: qrPassId,
        order_item_id: item.id as string,
        unit_index: unitIndex,
        token_hash: tokenHash,
      });
    }
  }

  const { data: confirmResult, error: confirmErr } = await admin.rpc(
    "confirm_order_payment_and_emit_qrs",
    {
      p_order_id: orderId,
      p_mp_payment_id: String(payment.id),
      p_mp_fee_cents: reconciled.mpFeeCents,
      p_mp_charges_cents: reconciled.mpChargesCents,
      p_platform_fee_cents: reconciled.platformFeeCents,
      p_net_venue_cents: reconciled.netToVenueCents,
      p_mp_raw_snapshot: reconciled.rawSnapshot,
      p_qr_rows: qrRows,
    },
  );

  if (confirmErr) {
    return NextResponse.json(
      { error: confirmErr.message },
      { status: 500 },
    );
  }

  return NextResponse.json({ received: true, result: confirmResult });
}
