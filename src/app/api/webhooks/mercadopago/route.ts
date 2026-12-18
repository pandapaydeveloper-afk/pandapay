import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { confirmOrderWithMercadoPagoPayment } from "@/modules/payments/confirm-order";
import {
  fetchMercadoPagoPayment,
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

  const topic =
    body.type ?? body.topic ?? searchParams.get("type") ?? searchParams.get("topic");
  const dataId = String(
    body.data?.id ??
      body.id ??
      searchParams.get("data.id") ??
      searchParams.get("id") ??
      "",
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

  const confirmed = await confirmOrderWithMercadoPagoPayment({
    orderId,
    venueId: order.venue_id as string,
    paymentMode: order.payment_mode_snapshot as PaymentMode,
    payment,
  });

  if (!confirmed.ok) {
    return NextResponse.json(
      { error: confirmed.error ?? "No se pudieron emitir los QR." },
      { status: 500 },
    );
  }

  return NextResponse.json({
    received: true,
    result: {
      ok: true,
      already_paid: confirmed.alreadyPaid ?? false,
      order_id: orderId,
      qr_count: confirmed.qrCount ?? 0,
    },
  });
}
