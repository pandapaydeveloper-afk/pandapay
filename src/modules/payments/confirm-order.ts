import "server-only";
import { randomUUID } from "node:crypto";
import { deriveDeterministicQrToken } from "@/lib/security/qr-token";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/modules/audit/service";
import {
  decryptMpOAuthPayload,
  fetchMercadoPagoPayment,
  reconcileMercadoPagoPayment,
  searchMercadoPagoPaymentsByOrder,
  type MercadoPagoPaymentResource,
} from "@/modules/payments/mercadopago";
import type { PaymentMode } from "@/types/domain";

async function resolveVenueMpAccessToken(
  venueId: string,
  paymentMode: PaymentMode,
): Promise<string | null> {
  const defaultToken = process.env.MP_ACCESS_TOKEN ?? "";
  if (paymentMode !== "split") {
    return defaultToken || null;
  }

  const admin = createSupabaseAdminClient();
  const { data: paySettings } = await admin
    .from("venue_payment_settings")
    .select("mp_oauth_data_encrypted")
    .eq("venue_id", venueId)
    .maybeSingle();

  if (paySettings?.mp_oauth_data_encrypted) {
    try {
      const oauth = decryptMpOAuthPayload(
        paySettings.mp_oauth_data_encrypted as string,
      );
      if (typeof oauth.access_token === "string" && oauth.access_token) {
        return oauth.access_token;
      }
    } catch {
      // Fallback al token principal si el payload OAuth no aplica
    }
  }

  return defaultToken || null;
}

async function buildAndEmitQrsForOrder(params: {
  orderId: string;
  mpPaymentId: string;
  mpFeeCents: number;
  mpChargesCents: number;
  platformFeeCents: number;
  netVenueCents: number;
  rawSnapshot: Record<string, unknown>;
}): Promise<{
  ok: boolean;
  alreadyPaid?: boolean;
  qrCount?: number;
  error?: string;
}> {
  const admin = createSupabaseAdminClient();
  const { data: orderItems, error: itemsErr } = await admin
    .from("order_items")
    .select("id, snapshot_name, item_type, quantity_purchased")
    .eq("order_id", params.orderId);

  if (itemsErr || !orderItems || orderItems.length === 0) {
    return { ok: false, error: "Ítems de orden no encontrados." };
  }

  const qrRows: {
    id: string;
    order_item_id: string;
    unit_index: number;
    token_hash: string;
  }[] = [];

  for (const item of orderItems) {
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
      p_order_id: params.orderId,
      p_mp_payment_id: params.mpPaymentId,
      p_mp_fee_cents: params.mpFeeCents,
      p_mp_charges_cents: params.mpChargesCents,
      p_platform_fee_cents: params.platformFeeCents,
      p_net_venue_cents: params.netVenueCents,
      p_mp_raw_snapshot: params.rawSnapshot,
      p_qr_rows: qrRows,
    },
  );

  if (confirmErr) {
    return { ok: false, error: confirmErr.message };
  }

  const resObj = confirmResult as {
    already_paid?: boolean;
    qr_count?: number;
  } | null;

  if (!resObj?.already_paid) {
    const { data: orderRow } = await admin
      .from("orders")
      .select("venue_id, buyer_id, gross_amount_cents")
      .eq("id", params.orderId)
      .maybeSingle();

    if (orderRow) {
      const { data: buyer } = await admin
        .from("profiles")
        .select("full_name, email, dni")
        .eq("id", orderRow.buyer_id as string)
        .maybeSingle();

      const itemsSummary = (orderItems ?? [])
        .map(
          (i) =>
            `${String(i.quantity_purchased)}x ${String(i.snapshot_name ?? "Pase")}`,
        )
        .join(", ");

      await recordAuditLog({
        venueId: orderRow.venue_id as string,
        actorProfileId: orderRow.buyer_id as string,
        actorRole: "buyer",
        action: "qr_passes_emitted",
        entityType: "orders",
        entityId: params.orderId,
        afterData: {
          buyer_name: buyer?.full_name ?? "Cliente PandaPay",
          buyer_email: buyer?.email ?? null,
          buyer_dni: buyer?.dni ?? null,
          items_summary: itemsSummary,
          qr_count: resObj?.qr_count ?? qrRows.length,
          gross_amount_cents: orderRow.gross_amount_cents,
          payment_id: params.mpPaymentId,
        },
      });
    }
  }

  return {
    ok: true,
    alreadyPaid: Boolean(resObj?.already_paid),
    qrCount: resObj?.qr_count ?? qrRows.length,
  };
}

/**
 * Confirma una orden sin costo ($0 / FREE o cortesía de administrador) emitiendo los QRs individuales.
 */
export async function confirmZeroCostOrder(params: {
  orderId: string;
  paymentReferenceId: string;
  rawSnapshot: Record<string, unknown>;
}): Promise<{
  ok: boolean;
  alreadyPaid?: boolean;
  qrCount?: number;
  error?: string;
}> {
  const admin = createSupabaseAdminClient();
  const { data: order, error } = await admin
    .from("orders")
    .select("id, gross_amount_cents")
    .eq("id", params.orderId)
    .maybeSingle();

  if (error || !order) {
    return { ok: false, error: "Orden sin costo no encontrada." };
  }

  if (Number(order.gross_amount_cents) !== 0) {
    return {
      ok: false,
      error: "Solo órdenes con importe $0 pueden confirmarse sin Mercado Pago.",
    };
  }

  return buildAndEmitQrsForOrder({
    orderId: params.orderId,
    mpPaymentId: params.paymentReferenceId,
    mpFeeCents: 0,
    mpChargesCents: 0,
    platformFeeCents: 0,
    netVenueCents: 0,
    rawSnapshot: params.rawSnapshot,
  });
}

/**
 * Confirma una orden aprobada por Mercado Pago y emite exactamente 1 QR individual por unidad,
 * de forma transaccional e idempotente (compartida por webhook y retorno directo del cliente).
 */
export async function confirmOrderWithMercadoPagoPayment(params: {
  orderId: string;
  venueId: string;
  paymentMode: PaymentMode;
  payment: MercadoPagoPaymentResource;
}): Promise<{
  ok: boolean;
  alreadyPaid?: boolean;
  qrCount?: number;
  error?: string;
}> {
  let payment = params.payment;

  // En Split, intentar obtener el detalle con el token OAuth del boliche si está vinculado
  if (params.paymentMode === "split") {
    const venueToken = await resolveVenueMpAccessToken(
      params.venueId,
      "split",
    );
    const defaultToken = process.env.MP_ACCESS_TOKEN ?? "";
    if (venueToken && venueToken !== defaultToken) {
      try {
        payment = await fetchMercadoPagoPayment(String(payment.id), venueToken);
      } catch {
        // Conservar pago verificado previamente
      }
    }
  }

  const reconciled = reconcileMercadoPagoPayment(params.paymentMode, payment);

  return buildAndEmitQrsForOrder({
    orderId: params.orderId,
    mpPaymentId: String(payment.id),
    mpFeeCents: reconciled.mpFeeCents,
    mpChargesCents: reconciled.mpChargesCents,
    platformFeeCents: reconciled.platformFeeCents,
    netVenueCents: reconciled.netToVenueCents,
    rawSnapshot: reconciled.rawSnapshot,
  });
}

/**
 * Consulta activamente a Mercado Pago si una orden pendiente (o vencida recientemente)
 * ya fue aprobada, para emitir los QRs sin depender de demoras o fallos del webhook.
 */
export async function syncPendingOrderWithMercadoPago(params: {
  orderId: string;
  mpPaymentIdHint?: string | null;
}): Promise<{ synced: boolean; status: string }> {
  const admin = createSupabaseAdminClient();
  const { data: order } = await admin
    .from("orders")
    .select("id, venue_id, payment_mode_snapshot, status")
    .eq("id", params.orderId)
    .maybeSingle();

  if (!order) {
    return { synced: false, status: "not_found" };
  }

  if (order.status === "paid") {
    return { synced: true, status: "paid" };
  }

  if (order.status !== "pending" && order.status !== "expired") {
    return { synced: false, status: order.status as string };
  }

  const mode = order.payment_mode_snapshot as PaymentMode;
  const mpToken = await resolveVenueMpAccessToken(order.venue_id as string, mode);
  if (!mpToken) {
    return { synced: false, status: order.status as string };
  }

  let matchedPayment: MercadoPagoPaymentResource | null = null;

  const hint = params.mpPaymentIdHint?.trim();
  if (hint && /^[0-9]+$/.test(hint)) {
    try {
      const candidate = await fetchMercadoPagoPayment(hint, mpToken);
      if (candidate.external_reference === order.id) {
        matchedPayment = candidate;
      }
    } catch {
      // Continuar con búsqueda por external_reference
    }
  }

  if (!matchedPayment) {
    const candidates = await searchMercadoPagoPaymentsByOrder(
      order.id as string,
      mpToken,
    );
    matchedPayment =
      candidates.find((p) => p.status === "approved") ?? candidates[0] ?? null;
  }

  if (!matchedPayment) {
    return { synced: false, status: order.status as string };
  }

  if (matchedPayment.status === "approved") {
    const confirmed = await confirmOrderWithMercadoPagoPayment({
      orderId: order.id as string,
      venueId: order.venue_id as string,
      paymentMode: mode,
      payment: matchedPayment,
    });
    if (confirmed.ok) {
      return { synced: true, status: "paid" };
    }
  } else if (
    matchedPayment.status === "rejected" ||
    matchedPayment.status === "cancelled"
  ) {
    await admin
      .from("orders")
      .update({
        status: "failed",
        mp_payment_id: String(matchedPayment.id),
      })
      .eq("id", order.id)
      .eq("status", "pending");
    return { synced: true, status: "failed" };
  }

  return { synced: false, status: order.status as string };
}

/**
 * Sincroniza órdenes pendientes recientes del comprador al abrir Mis QR,
 * asegurando que los QRs aparezcan incluso si el usuario cerró Mercado Pago antes del retorno.
 */
export async function syncRecentPendingBuyerOrders(
  buyerId: string,
): Promise<void> {
  if (!process.env.MP_ACCESS_TOKEN) return;

  const admin = createSupabaseAdminClient();
  const sinceIso = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();

  const { data: pendingOrders } = await admin
    .from("orders")
    .select("id")
    .eq("buyer_id", buyerId)
    .in("status", ["pending", "expired"])
    .not("mp_preference_id", "is", null)
    .gte("created_at", sinceIso)
    .order("created_at", { ascending: false })
    .limit(5);

  if (!pendingOrders || pendingOrders.length === 0) return;

  await Promise.all(
    pendingOrders.map((o) =>
      syncPendingOrderWithMercadoPago({ orderId: o.id as string }).catch(
        () => undefined,
      ),
    ),
  );
}
