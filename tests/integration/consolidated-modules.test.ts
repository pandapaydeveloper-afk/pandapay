/**
 * Suite real contra Supabase para validar la migración 0016:
 * - Venta anticipada de consumiciones (descuento server-side y tope de unidades)
 * - Entradas General/VIP con cupo máximo por categoría
 * - Desbloqueo del QR de entrada recién 30 minutos antes del inicio del evento
 */
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { deriveDeterministicQrToken } from "@/lib/security/qr-token";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

const hasDevDatabase =
  supabaseUrl.startsWith("https://") &&
  !supabaseUrl.includes("TU-PROYECTO") &&
  serviceRoleKey.length > 20 &&
  !serviceRoleKey.includes("reemplazar-con");

describe("Módulos Consolidados 0016 — Preventas Barra, Cupo VIP y Desbloqueo QR 30m", () => {
  if (!hasDevDatabase) {
    it.skip("Requiere .env.local conectado a Supabase de desarrollo", () => {});
    return;
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const createdUserIds: string[] = [];
  const createdVenueIds: string[] = [];
  const createdOrderIds: string[] = [];

  let buyerId = "";
  let doorMembershipId = "";
  let venueId = "";
  let productId = "";
  let batchId = "";
  let doorsOpenIso = "";
  let is0016Applied = false;

  beforeAll(async () => {
    const probe = await admin
      .from("product_presales")
      .select("id")
      .limit(1);

    if (probe.error) {
      is0016Applied = false;
      return;
    }
    is0016Applied = true;

    const pass = `Panda0016!${suffix}`;
    const [buyerRes, doorRes] = await Promise.all([
      admin.auth.admin.createUser({
        email: `m0016-buyer-${suffix}@test.pandapay.local`,
        password: pass,
        email_confirm: true,
      }),
      admin.auth.admin.createUser({
        email: `m0016-door-${suffix}@test.pandapay.local`,
        password: pass,
        email_confirm: true,
      }),
    ]);

    if (!buyerRes.data.user || !doorRes.data.user) {
      throw new Error("No se pudieron crear usuarios para prueba 0016.");
    }
    buyerId = buyerRes.data.user.id;
    const doorUserId = doorRes.data.user.id;
    createdUserIds.push(buyerId, doorUserId);

    const { data: venue, error: vErr } = await admin
      .from("venues")
      .insert({
        name: `Test 0016 ${suffix}`,
        slug: `test-0016-${suffix.toLowerCase()}`,
        venue_code: `T16${suffix.slice(0, 5)}`,
        status: "active",
        carousel_autoplay: true,
        carousel_interval_seconds: 5,
      })
      .select("id")
      .single();

    if (vErr || !venue) {
      throw new Error(`Error creando venue 0016: ${vErr?.message}`);
    }
    venueId = venue.id;
    createdVenueIds.push(venueId);

    await admin.from("venue_payment_settings").insert({
      venue_id: venueId,
      centralized_enabled: true,
      active_mode: "centralized",
    });

    const { data: doorMem } = await admin
      .from("venue_memberships")
      .insert({
        venue_id: venueId,
        profile_id: doorUserId,
        role: "door_staff",
        username: `door16_${suffix.toLowerCase()}`,
        status: "active",
      })
      .select("id")
      .single();

    doorMembershipId = doorMem!.id;

    const { data: prod } = await admin
      .from("products")
      .insert({
        venue_id: venueId,
        name: "Fernet Anticipado",
        price_cents: 1000000,
        is_available: true,
      })
      .select("id")
      .single();

    productId = prod!.id;

    const nowMs = Date.now();
    await admin.from("product_presales").insert({
      venue_id: venueId,
      product_id: productId,
      discount_percent: 15,
      starts_at: new Date(nowMs - 60 * 60 * 1000).toISOString(),
      ends_at: new Date(nowMs + 24 * 60 * 60 * 1000).toISOString(),
      max_units: 3,
      is_active: true,
    });

    const doorsOpen = new Date(nowMs + 2 * 60 * 60 * 1000);
    const doorsClose = new Date(nowMs + 8 * 60 * 60 * 1000);
    doorsOpenIso = doorsOpen.toISOString();

    const { data: ev } = await admin
      .from("events")
      .insert({
        venue_id: venueId,
        title: `Noche VIP ${suffix}`,
        event_date: doorsOpen.toISOString().slice(0, 10),
        doors_open_at: doorsOpenIso,
        doors_close_at: doorsClose.toISOString(),
        status: "published",
      })
      .select("id")
      .single();

    const { data: tt } = await admin
      .from("ticket_types")
      .insert({
        venue_id: venueId,
        event_id: ev!.id,
        name: "Entrada VIP",
        tier_category: "vip",
        total_capacity: 2,
        entry_valid_from: doorsOpenIso,
        entry_valid_until: doorsClose.toISOString(),
        is_active: true,
      })
      .select("id")
      .single();

    const { data: batch } = await admin
      .from("presale_batches")
      .insert({
        venue_id: venueId,
        ticket_type_id: tt!.id,
        name: "Lote VIP",
        batch_order: 1,
        price_cents: 2000000,
        stock_total: 2,
        starts_at: new Date(nowMs - 60 * 60 * 1000).toISOString(),
        ends_at: doorsClose.toISOString(),
        is_active: true,
      })
      .select("id")
      .single();

    batchId = batch!.id;
  });

  afterAll(async () => {
    if (createdOrderIds.length > 0) {
      await admin.from("qr_validations").delete().in("venue_id", createdVenueIds);
      await admin.from("qr_passes").delete().in("order_id", createdOrderIds);
      await admin
        .from("venue_ledger_entries")
        .delete()
        .in("order_id", createdOrderIds);
      await admin.from("orders").delete().in("id", createdOrderIds);
    }
    if (createdVenueIds.length > 0) {
      await admin.from("venues").delete().in("id", createdVenueIds);
    }
    for (const uid of createdUserIds) {
      await admin.auth.admin.deleteUser(uid);
    }
  });

  it("aplica descuento de preventa en barra, respeta cupo VIP y desbloquea QR 30 min antes", async () => {
    if (!is0016Applied) {
      throw new Error(
        "La migración 0016 aún no fue ejecutada en Supabase. Ejecutá supabase/migrations/0016_consolidated_admin_modules.sql en el SQL Editor.",
      );
    }

    // 1. Intentar comprar 3 entradas VIP cuando el cupo máximo es 2 -> debe frenar
    const overCap = await admin.rpc("create_order_with_stock_reservation", {
      p_venue_id: venueId,
      p_buyer_id: buyerId,
      p_idempotency_key: `m0016-over-${suffix}`,
      p_items: [{ item_type: "ticket", item_ref_id: batchId, quantity: 3 }],
    });
    expect(overCap.error).not.toBeNull();

    // 2. Comprar 1 entrada VIP + 2 fernets con 15% OFF
    const orderRes = await admin.rpc("create_order_with_stock_reservation", {
      p_venue_id: venueId,
      p_buyer_id: buyerId,
      p_idempotency_key: `m0016-ok-${suffix}`,
      p_items: [
        { item_type: "ticket", item_ref_id: batchId, quantity: 1 },
        { item_type: "product", item_ref_id: productId, quantity: 2 },
      ],
    });
    expect(orderRes.error).toBeNull();
    const created = orderRes.data as {
      order_id: string;
      gross_amount_cents: number;
    };
    createdOrderIds.push(created.order_id);

    // 1 * 2000000 + 2 * 850000 (15% OFF de 1000000) = 3700000
    expect(created.gross_amount_cents).toBe(3700000);

    // 3. Emitir QRs
    const { data: orderItems } = await admin
      .from("order_items")
      .select("id, item_type, quantity_purchased")
      .eq("order_id", created.order_id);

    process.env.QR_SIGNING_SECRET = `sec-0016-${suffix}-1234567890`;
    let vipRawToken = "";
    const qrRows: Array<{
      id: string;
      order_item_id: string;
      unit_index: number;
      token_hash: string;
    }> = [];

    for (const oi of orderItems ?? []) {
      for (let idx = 1; idx <= (oi.quantity_purchased as number); idx += 1) {
        const id = randomUUID();
        const { rawToken, tokenHash } = deriveDeterministicQrToken({
          qrPassId: id,
          orderItemId: oi.id as string,
          unitIndex: idx,
        });
        if (oi.item_type === "ticket") {
          vipRawToken = rawToken;
        }
        qrRows.push({
          id,
          order_item_id: oi.id as string,
          unit_index: idx,
          token_hash: tokenHash,
        });
      }
    }

    const confirmRes = await admin.rpc("confirm_order_payment_and_emit_qrs", {
      p_order_id: created.order_id,
      p_mp_payment_id: `mp-0016-${suffix}`,
      p_mp_fee_cents: 0,
      p_mp_charges_cents: 0,
      p_platform_fee_cents: 0,
      p_net_venue_cents: 3700000,
      p_mp_raw_snapshot: { test: true },
      p_qr_rows: qrRows,
    });
    expect(confirmRes.error).toBeNull();

    // 4. Validar en puerta 2h antes (bloqueado hasta 30m antes)
    const { tokenHash } = deriveDeterministicQrToken({
      qrPassId: qrRows.find((r) =>
        (orderItems ?? []).some(
          (oi) => oi.id === r.order_item_id && oi.item_type === "ticket",
        ),
      )!.id,
      orderItemId: (orderItems ?? []).find((oi) => oi.item_type === "ticket")!
        .id as string,
      unitIndex: 1,
    });
    expect(vipRawToken.length).toBeGreaterThan(10);

    const earlyScan = await admin.rpc("validate_qr_pass_atomic", {
      p_token_hash: tokenHash,
      p_staff_membership_id: doorMembershipId,
      p_staff_venue_id: venueId,
      p_staff_role: "door_staff",
      p_now: new Date(Date.parse(doorsOpenIso) - 45 * 60 * 1000).toISOString(),
    });
    expect(earlyScan.error).toBeNull();
    expect((earlyScan.data as { approved: boolean; result: string }).approved).toBe(
      false,
    );
    expect((earlyScan.data as { result: string }).result).toBe(
      "rejected_invalid_time",
    );

    // 5. Validar 20 min antes -> desbloqueado y aprobado
    const validScan = await admin.rpc("validate_qr_pass_atomic", {
      p_token_hash: tokenHash,
      p_staff_membership_id: doorMembershipId,
      p_staff_venue_id: venueId,
      p_staff_role: "door_staff",
      p_now: new Date(Date.parse(doorsOpenIso) - 20 * 60 * 1000).toISOString(),
    });
    expect(validScan.error).toBeNull();
    expect((validScan.data as { approved: boolean; result: string }).approved).toBe(
      true,
    );
    expect((validScan.data as { result: string }).result).toBe("approved");
  });
});
