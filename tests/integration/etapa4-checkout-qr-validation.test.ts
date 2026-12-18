/**
 * Suite real contra Supabase para validar RPCs transaccionales de Etapa 4:
 * - Reserva atómica de preventas + creación de orden mixta (precios desde BD)
 * - Confirmación idempotente + emisión exacta de 1 QR por unidad (2 entradas + 3 tragos = 5 QR)
 * - Validación atómica diferenciada Puerta/Barra + aislamiento entre boliches + anti doble escaneo simultáneo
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

describe("Etapa 4 — Integración real Reserva Stock, Emisión QR Idempotente y Escáner Atómico", () => {
  if (!hasDevDatabase) {
    it.skip("Requiere .env.local conectado a Supabase de desarrollo", () => {});
    return;
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const qrSecret = `etapa4-test-secret-${suffix}-1234567890`;
  const createdUserIds: string[] = [];
  const createdVenueIds: string[] = [];
  const createdOrderIds: string[] = [];

  let venueAId = "";
  let venueBId = "";
  let buyerId = "";
  let doorMembershipAId = "";
  let barMembershipAId = "";
  let barMembershipBId = "";
  let batchId = "";
  let productId = "";
  let orderId = "";

  let ticketToken1 = "";
  let drinkToken1 = "";

  beforeAll(async () => {
    const pass = `PandaE4!${suffix}`;
    const [buyerRes, doorRes, barARes, barBRes] = await Promise.all([
      admin.auth.admin.createUser({
        email: `e4-buyer-${suffix}@test.pandapay.local`,
        password: pass,
        email_confirm: true,
      }),
      admin.auth.admin.createUser({
        email: `e4-door-a-${suffix}@test.pandapay.local`,
        password: pass,
        email_confirm: true,
      }),
      admin.auth.admin.createUser({
        email: `e4-bar-a-${suffix}@test.pandapay.local`,
        password: pass,
        email_confirm: true,
      }),
      admin.auth.admin.createUser({
        email: `e4-bar-b-${suffix}@test.pandapay.local`,
        password: pass,
        email_confirm: true,
      }),
    ]);

    buyerId = buyerRes.data.user!.id;
    createdUserIds.push(
      buyerId,
      doorRes.data.user!.id,
      barARes.data.user!.id,
      barBRes.data.user!.id,
    );

    const { data: venues } = await admin
      .from("venues")
      .insert([
        {
          name: `Club E4 A ${suffix}`,
          slug: `club-e4-a-${suffix.toLowerCase()}`,
          venue_code: `E4A${suffix.slice(0, 5)}`,
          status: "active",
        },
        {
          name: `Club E4 B ${suffix}`,
          slug: `club-e4-b-${suffix.toLowerCase()}`,
          venue_code: `E4B${suffix.slice(0, 5)}`,
          status: "active",
        },
      ])
      .select("id, name");

    venueAId = venues!.find((v) => v.name.includes(" A "))!.id;
    venueBId = venues!.find((v) => v.name.includes(" B "))!.id;
    createdVenueIds.push(venueAId, venueBId);

    const { data: mems } = await admin
      .from("venue_memberships")
      .insert([
        {
          venue_id: venueAId,
          profile_id: doorRes.data.user!.id,
          role: "door_staff",
          username: `door_a_${suffix.toLowerCase()}`,
          status: "active",
        },
        {
          venue_id: venueAId,
          profile_id: barARes.data.user!.id,
          role: "bar_staff",
          username: `bar_a_${suffix.toLowerCase()}`,
          status: "active",
        },
        {
          venue_id: venueBId,
          profile_id: barBRes.data.user!.id,
          role: "bar_staff",
          username: `bar_b_${suffix.toLowerCase()}`,
          status: "active",
        },
      ])
      .select("id, venue_id, role");

    doorMembershipAId = mems!.find(
      (m) => m.venue_id === venueAId && m.role === "door_staff",
    )!.id;
    barMembershipAId = mems!.find(
      (m) => m.venue_id === venueAId && m.role === "bar_staff",
    )!.id;
    barMembershipBId = mems!.find((m) => m.venue_id === venueBId)!.id;

    // Producto de $8.500 y evento con ventana activa ahora
    const { data: prod } = await admin
      .from("products")
      .insert({
        venue_id: venueAId,
        name: "Fernet Branca",
        price_cents: 850000,
        is_available: true,
      })
      .select("id")
      .single();
    productId = prod!.id;

    const now = Date.now();
    const validFrom = new Date(now - 3600 * 1000).toISOString();
    const validUntil = new Date(now + 4 * 3600 * 1000).toISOString();

    const { data: ev } = await admin
      .from("events")
      .insert({
        venue_id: venueAId,
        title: "Fiesta E4",
        event_date: new Date(now).toISOString().slice(0, 10),
        doors_open_at: validFrom,
        doors_close_at: validUntil,
        status: "published",
      })
      .select("id")
      .single();

    const { data: tt } = await admin
      .from("ticket_types")
      .insert({
        venue_id: venueAId,
        event_id: ev!.id,
        name: "VIP E4",
        total_capacity: 100,
        entry_valid_from: validFrom,
        entry_valid_until: validUntil,
        is_active: true,
      })
      .select("id")
      .single();

    const { data: batch } = await admin
      .from("presale_batches")
      .insert({
        venue_id: venueAId,
        ticket_type_id: tt!.id,
        name: "Preventa 1",
        batch_order: 1,
        price_cents: 1200000,
        stock_total: 5,
        starts_at: validFrom,
        ends_at: validUntil,
        is_active: true,
      })
      .select("id")
      .single();
    batchId = batch!.id;
  });

  afterAll(async () => {
    if (createdVenueIds.length > 0) {
      await admin.from("qr_validations").delete().in("venue_id", createdVenueIds);
      await admin.from("venue_ledger_entries").delete().in("venue_id", createdVenueIds);
    }
    if (createdOrderIds.length > 0) {
      await admin.from("orders").delete().in("id", createdOrderIds);
    }
    if (createdVenueIds.length > 0) {
      await admin.from("venues").delete().in("id", createdVenueIds);
    }
    if (createdUserIds.length > 0) {
      await Promise.all(
        createdUserIds.map((uid) => admin.auth.admin.deleteUser(uid)),
      );
    }
  });

  it("reserva cupo atómicamente, emite exactamente 1 QR por unidad y tolera reintentos idempotentes", async () => {
    const idemKey = `e4-idem-${suffix}`;
    const payload = {
      p_venue_id: venueAId,
      p_buyer_id: buyerId,
      p_idempotency_key: idemKey,
      p_items: [
        { item_type: "ticket", item_ref_id: batchId, quantity: 2 },
        { item_type: "product", item_ref_id: productId, quantity: 3 },
      ],
    };

    const { data: res1, error: err1 } = await admin.rpc(
      "create_order_with_stock_reservation",
      payload,
    );
    expect(err1).toBeNull();
    orderId = (res1 as { order_id: string }).order_id;
    createdOrderIds.push(orderId);

    // 2 * 1200000 + 3 * 850000 = 4950000 cents
    expect((res1 as { gross_amount_cents: number }).gross_amount_cents).toBe(
      4950000,
    );

    // Repetir con misma idempotencyKey no duplica reserva
    const { data: res2 } = await admin.rpc(
      "create_order_with_stock_reservation",
      payload,
    );
    expect((res2 as { already_exists: boolean }).already_exists).toBe(true);

    const { data: batchAfterReserve } = await admin
      .from("presale_batches")
      .select("stock_reserved, stock_sold")
      .eq("id", batchId)
      .single();
    expect(batchAfterReserve?.stock_reserved).toBe(2);
    expect(batchAfterReserve?.stock_sold).toBe(0);

    // Preparar 5 QR individuales (2 entradas + 3 tragos)
    const { data: orderItems } = await admin
      .from("order_items")
      .select("id, item_type, quantity_purchased")
      .eq("order_id", orderId);

    const qrRows: {
      id: string;
      order_item_id: string;
      unit_index: number;
      token_hash: string;
    }[] = [];

    for (const item of orderItems ?? []) {
      const qty = item.quantity_purchased as number;
      for (let unit = 1; unit <= qty; unit += 1) {
        const id = randomUUID();
        const { rawToken, tokenHash } = deriveDeterministicQrToken(
          { qrPassId: id, orderItemId: item.id as string, unitIndex: unit },
          qrSecret,
        );
        if (item.item_type === "ticket" && unit === 1) ticketToken1 = rawToken;
        if (item.item_type === "product" && unit === 1) drinkToken1 = rawToken;
        qrRows.push({
          id,
          order_item_id: item.id as string,
          unit_index: unit,
          token_hash: tokenHash,
        });
      }
    }

    const confirmPayload = {
      p_order_id: orderId,
      p_mp_payment_id: `mp-test-${suffix}`,
      p_mp_fee_cents: 222750,
      p_mp_charges_cents: 0,
      p_platform_fee_cents: 0,
      p_net_venue_cents: 4727250,
      p_mp_raw_snapshot: { test: true },
      p_qr_rows: qrRows,
    };

    const { data: c1, error: cErr1 } = await admin.rpc(
      "confirm_order_payment_and_emit_qrs",
      confirmPayload,
    );
    expect(cErr1).toBeNull();
    expect((c1 as { qr_count: number }).qr_count).toBe(5);

    // Reintento idempotente de webhook no duplica QR
    const { data: c2, error: cErr2 } = await admin.rpc(
      "confirm_order_payment_and_emit_qrs",
      confirmPayload,
    );
    expect(cErr2).toBeNull();
    expect((c2 as { already_paid: boolean }).already_paid).toBe(true);
    expect((c2 as { qr_count: number }).qr_count).toBe(5);

    const { data: batchAfterPay } = await admin
      .from("presale_batches")
      .select("stock_reserved, stock_sold")
      .eq("id", batchId)
      .single();
    expect(batchAfterPay?.stock_reserved).toBe(0);
    expect(batchAfterPay?.stock_sold).toBe(2);
  });

  it("aplica aislamiento por boliche, separación Puerta/Barra y bloqueo contra doble escaneo simultáneo", async () => {
    const { createHash } = await import("node:crypto");
    const hashOf = (tok: string) =>
      createHash("sha256").update(tok, "utf8").digest("hex");

    // 1. Staff de Boliche B no puede validar QR de Boliche A
    const { data: wrongVenue } = await admin.rpc("validate_qr_pass_atomic", {
      p_token_hash: hashOf(drinkToken1),
      p_staff_membership_id: barMembershipBId,
      p_staff_venue_id: venueBId,
      p_staff_role: "bar_staff",
    });
    expect((wrongVenue as { approved: boolean }).approved).toBe(false);
    expect((wrongVenue as { result: string }).result).toBe("rejected_wrong_venue");

    // 2. Puerta NO puede validar consumición; Barra NO puede validar entrada
    const { data: doorTriesDrink } = await admin.rpc("validate_qr_pass_atomic", {
      p_token_hash: hashOf(drinkToken1),
      p_staff_membership_id: doorMembershipAId,
      p_staff_venue_id: venueAId,
      p_staff_role: "door_staff",
    });
    expect((doorTriesDrink as { result: string }).result).toBe("rejected_wrong_role");

    const { data: barTriesTicket } = await admin.rpc("validate_qr_pass_atomic", {
      p_token_hash: hashOf(ticketToken1),
      p_staff_membership_id: barMembershipAId,
      p_staff_venue_id: venueAId,
      p_staff_role: "bar_staff",
    });
    expect((barTriesTicket as { result: string }).result).toBe("rejected_wrong_role");

    // 3. Puerta valida entrada #1 correctamente
    const { data: doorOk } = await admin.rpc("validate_qr_pass_atomic", {
      p_token_hash: hashOf(ticketToken1),
      p_staff_membership_id: doorMembershipAId,
      p_staff_venue_id: venueAId,
      p_staff_role: "door_staff",
    });
    expect((doorOk as { approved: boolean }).approved).toBe(true);

    // 4. Barra escanea trago #1 -> pasa a "preparing" con PIN de 3 cifras (no consume aún)
    const { data: barScan } = await admin.rpc("validate_qr_pass_atomic", {
      p_token_hash: hashOf(drinkToken1),
      p_staff_membership_id: barMembershipAId,
      p_staff_venue_id: venueAId,
      p_staff_role: "bar_staff",
    });
    const barScanData = barScan as {
      approved: boolean;
      result: string;
      stage: string;
      qr_pass_id: string;
      pickup_pin: string;
      customer_name: string;
    };
    expect(barScanData.approved).toBe(true);
    expect(barScanData.result).toBe("preparing_started");
    expect(barScanData.stage).toBe("preparing");
    expect(barScanData.pickup_pin).toMatch(/^[0-9]{3}$/);

    // 5. Liberación doble con concurrencia simultánea: solo 1 confirma entrega, el 2° se rechaza
    const [confirm1, confirm2] = await Promise.all([
      admin.rpc("confirm_bar_qr_delivery_atomic", {
        p_qr_pass_id: barScanData.qr_pass_id,
        p_staff_membership_id: barMembershipAId,
        p_staff_venue_id: venueAId,
        p_staff_role: "bar_staff",
      }),
      admin.rpc("confirm_bar_qr_delivery_atomic", {
        p_qr_pass_id: barScanData.qr_pass_id,
        p_staff_membership_id: barMembershipAId,
        p_staff_venue_id: venueAId,
        p_staff_role: "bar_staff",
      }),
    ]);

    const results = [
      confirm1.data as { approved: boolean; result: string },
      confirm2.data as { approved: boolean; result: string },
    ];
    expect(results.filter((r) => r.approved)).toHaveLength(1);
    expect(
      results.filter((r) => !r.approved && r.result === "rejected_already_used"),
    ).toHaveLength(1);
  });
});
