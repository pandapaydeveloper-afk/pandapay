import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicEnv } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isClientProfileComplete } from "@/modules/auth/contracts";
import { getAuthenticatedActor } from "@/modules/auth/server";
import { confirmZeroCostOrder } from "@/modules/payments/confirm-order";
import {
  createMercadoPagoPreference,
  decryptMpOAuthPayload,
} from "@/modules/payments/mercadopago";

function resolveBrowserOrigin(
  request: NextRequest,
  fallbackUrl: string,
): string {
  const originHeader = request.headers.get("origin");
  if (
    originHeader &&
    (originHeader.startsWith("https://") || originHeader.startsWith("http://"))
  ) {
    return originHeader.replace(/\/+$/, "");
  }

  const host =
    request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (host) {
    const proto =
      request.headers.get("x-forwarded-proto") ||
      (host.startsWith("localhost") || host.startsWith("127.0.0.1")
        ? "http"
        : "https");
    return `${proto}://${host}`.replace(/\/+$/, "");
  }

  return fallbackUrl;
}

export async function POST(request: NextRequest) {
  const actor = await getAuthenticatedActor();
  if (!actor) {
    return NextResponse.json(
      { error: "Iniciá sesión para continuar con la compra." },
      { status: 401 },
    );
  }

  if (!isClientProfileComplete(actor.profile)) {
    return NextResponse.json(
      {
        error:
          "Completá tu nombre completo, edad y DNI en tu perfil antes de realizar una compra.",
      },
      { status: 403 },
    );
  }

  let body: {
    venueId?: string;
    idempotencyKey?: string;
    items?: {
      itemType: "ticket" | "product";
      itemRefId: string;
      quantity: number;
    }[];
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const venueId = (body.venueId ?? "").trim();
  const rawItems = body.items ?? [];
  if (!venueId || rawItems.length === 0) {
    return NextResponse.json(
      { error: "El carrito está vacío o falta el boliche." },
      { status: 400 },
    );
  }

  const idempotencyKey =
    (body.idempotencyKey ?? "").trim() || `ord-${actor.profile.id}-${randomUUID()}`;

  const admin = createSupabaseAdminClient();

  // 1. Liberar preventas vencidas antes de reservar
  await admin.rpc("release_expired_order_reservations");

  // 2. Reservar stock y crear orden con precios calculados 100% en servidor
  const rpcItems = rawItems.map((i) => ({
    item_type: i.itemType,
    item_ref_id: i.itemRefId,
    quantity: i.quantity,
  }));

  const { data: orderResult, error: rpcErr } = await admin.rpc(
    "create_order_with_stock_reservation",
    {
      p_venue_id: venueId,
      p_buyer_id: actor.profile.id,
      p_idempotency_key: idempotencyKey,
      p_items: rpcItems,
    },
  );

  if (rpcErr || !orderResult) {
    return NextResponse.json(
      { error: rpcErr?.message ?? "No se pudo reservar la orden." },
      { status: 400 },
    );
  }

  const created = orderResult as {
    order_id: string;
    gross_amount_cents: number;
    payment_mode_snapshot: "split" | "centralized";
  };

  const { appUrl } = getPublicEnv();
  const browserOrigin = resolveBrowserOrigin(request, appUrl);

  // Órdenes con total $0 (FREE): emitir QRs individuales directamente sin Mercado Pago
  if (created.gross_amount_cents === 0) {
    const freeConfirmed = await confirmZeroCostOrder({
      orderId: created.order_id,
      paymentReferenceId: `free-${created.order_id}`,
      rawSnapshot: {
        source: "free_checkout",
        gross_amount_cents: 0,
      },
    });

    if (!freeConfirmed.ok) {
      return NextResponse.json(
        { error: freeConfirmed.error ?? "No se pudieron emitir los pases FREE." },
        { status: 400 },
      );
    }

    return NextResponse.json({
      orderId: created.order_id,
      grossAmountCents: 0,
      paymentMode: created.payment_mode_snapshot,
      isFreeOrder: true,
      mercadoPagoConfigured: true,
      redirectUrl: `${browserOrigin}/checkout/resultado?status=approved&orderId=${created.order_id}`,
    });
  }

  // Cargar detalle de ítems y datos del boliche/modalidad para crear preferencia en Mercado Pago
  const [{ data: venue }, { data: paySettings }, { data: orderItems }] =
    await Promise.all([
      admin.from("venues").select("name").eq("id", venueId).single(),
      admin
        .from("venue_payment_settings")
        .select("*")
        .eq("venue_id", venueId)
        .single(),
      admin
        .from("order_items")
        .select("snapshot_name, unit_price_cents, quantity_purchased")
        .eq("order_id", created.order_id),
    ]);

  let mpAccessToken = process.env.MP_ACCESS_TOKEN ?? "";
  let marketplaceFeePesos: number | undefined = undefined;

  if (created.payment_mode_snapshot === "split") {
    if (paySettings?.mp_oauth_data_encrypted) {
      const oauth = decryptMpOAuthPayload(
        paySettings.mp_oauth_data_encrypted as string,
      );
      if (typeof oauth.access_token === "string") {
        mpAccessToken = oauth.access_token;
      }
    }
    const bps = Number(paySettings?.split_commission_bps ?? 0);
    if (bps > 0) {
      marketplaceFeePesos = Number(
        (((created.gross_amount_cents / 100) * bps) / 10000).toFixed(2),
      );
    }
  }

  if (!mpAccessToken) {
    return NextResponse.json(
      {
        orderId: created.order_id,
        grossAmountCents: created.gross_amount_cents,
        paymentMode: created.payment_mode_snapshot,
        mercadoPagoConfigured: false,
        error:
          "Orden reservada por 15 minutos, pero falta MP_ACCESS_TOKEN en el entorno del servidor para abrir Mercado Pago.",
      },
      { status: 503 },
    );
  }

  try {
    const preference = await createMercadoPagoPreference({
      accessToken: mpAccessToken,
      orderId: created.order_id,
      venueName: (venue?.name as string) ?? "PandaPay",
      items: (orderItems ?? []).map((oi) => ({
        title: oi.snapshot_name as string,
        quantity: oi.quantity_purchased as number,
        unitPricePesos: Number(((oi.unit_price_cents as number) / 100).toFixed(2)),
      })),
      marketplaceFeePesos,
      appUrl,
      backUrlsBaseUrl: browserOrigin,
    });

    await admin
      .from("orders")
      .update({ mp_preference_id: preference.id })
      .eq("id", created.order_id);

    return NextResponse.json({
      orderId: created.order_id,
      grossAmountCents: created.gross_amount_cents,
      paymentMode: created.payment_mode_snapshot,
      preferenceId: preference.id,
      initPoint: preference.initPoint,
      sandboxInitPoint: preference.sandboxInitPoint,
      mercadoPagoConfigured: true,
    });
  } catch (err) {
    return NextResponse.json(
      {
        orderId: created.order_id,
        error:
          err instanceof Error
            ? err.message
            : "Error comunicándose con Mercado Pago.",
      },
      { status: 502 },
    );
  }
}
