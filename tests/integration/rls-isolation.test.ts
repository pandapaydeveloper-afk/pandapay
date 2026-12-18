/**
 * Suite de pruebas reales contra PostgreSQL / Supabase (Fase 2 de la Etapa 1).
 * Requiere .env.local conectado a un proyecto Supabase de desarrollo con las
 * migraciones 0001..0006 aplicadas.
 *
 * Ejecutar con: npm run test:integration
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

const hasDevDatabase =
  supabaseUrl.startsWith("https://") &&
  !supabaseUrl.includes("TU-PROYECTO") &&
  supabaseAnonKey.length > 20 &&
  !supabaseAnonKey.includes("reemplazar-con") &&
  serviceRoleKey.length > 20 &&
  !serviceRoleKey.includes("reemplazar-con");

async function createAuthedTestUser(
  admin: SupabaseClient,
  email: string,
  password: string,
  fullName: string,
) {
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (createErr || !created.user) {
    throw new Error(`No se pudo crear usuario test ${email}: ${createErr?.message}`);
  }

  const client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error: signInErr } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (signInErr) {
    throw new Error(`No se pudo autenticar usuario test ${email}: ${signInErr.message}`);
  }

  return { userId: created.user.id, client };
}

describe("Integración real Supabase — Migraciones, RLS, PostGIS y Unicidad QR (Fase 2)", () => {
  if (!hasDevDatabase) {
    it.skip("Requiere .env.local conectado al proyecto Supabase de desarrollo", () => { });
    return;
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const runSuffix = randomUUID().slice(0, 8).toUpperCase();
  const createdUserIds: string[] = [];
  const createdVenueIds: string[] = [];
  const createdOrderIds: string[] = [];
  const createdQrValidationIds: string[] = [];

  let ownerA: { userId: string; client: SupabaseClient };
  let ownerB: { userId: string; client: SupabaseClient };
  let doorStaffA: { userId: string; client: SupabaseClient };
  let barStaffA: { userId: string; client: SupabaseClient };
  let buyerClient: { userId: string; client: SupabaseClient };

  let venueAId = "";
  let venueBId = "";
  let doorMembershipAId = "";
  let barMembershipAId = "";
  let productAId = "";
  let ticketPassAId = "";
  let consumptionPassAId = "";
  let ticketOrderItemAId = "";
  let orderAId = "";
  let orderBId = "";

  beforeAll(async () => {
    const pass = `PandaTest!${runSuffix}`;
    [ownerA, ownerB, doorStaffA, barStaffA, buyerClient] = await Promise.all([
      createAuthedTestUser(admin, `owner-a-${runSuffix}@test.pandapay.local`, pass, "Owner A"),
      createAuthedTestUser(admin, `owner-b-${runSuffix}@test.pandapay.local`, pass, "Owner B"),
      createAuthedTestUser(admin, `door-a-${runSuffix}@test.pandapay.local`, pass, "Door A"),
      createAuthedTestUser(admin, `bar-a-${runSuffix}@test.pandapay.local`, pass, "Bar A"),
      createAuthedTestUser(admin, `buyer-${runSuffix}@test.pandapay.local`, pass, "Buyer 1"),
    ]);

    createdUserIds.push(
      ownerA.userId,
      ownerB.userId,
      doorStaffA.userId,
      barStaffA.userId,
      buyerClient.userId,
    );

    // Crear dos boliches con coordenadas PostGIS reales (Palermo y Recoleta, Buenos Aires)
    const { data: vA, error: vAErr } = await admin
      .from("venues")
      .insert({
        name: `Test Club A ${runSuffix}`,
        slug: `test-club-a-${runSuffix.toLowerCase()}`,
        venue_code: `TSTA${runSuffix.slice(0, 4)}`,
        city: "Buenos Aires",
        location: "SRID=4326;POINT(-58.4316 -34.5885)",
        status: "active",
      })
      .select("id")
      .single();
    if (vAErr || !vA) throw new Error(`Error creando venue A: ${vAErr?.message}`);
    venueAId = vA.id;
    createdVenueIds.push(venueAId);

    const { data: vB, error: vBErr } = await admin
      .from("venues")
      .insert({
        name: `Test Club B ${runSuffix}`,
        slug: `test-club-b-${runSuffix.toLowerCase()}`,
        venue_code: `TSTB${runSuffix.slice(0, 4)}`,
        city: "Buenos Aires",
        location: "SRID=4326;POINT(-58.3925 -34.5875)",
        status: "active",
      })
      .select("id")
      .single();
    if (vBErr || !vB) throw new Error(`Error creando venue B: ${vBErr?.message}`);
    venueBId = vB.id;
    createdVenueIds.push(venueBId);

    // Asignar membresías
    const { data: mems, error: memErr } = await admin
      .from("venue_memberships")
      .insert([
        { venue_id: venueAId, profile_id: ownerA.userId, role: "owner", status: "active" },
        { venue_id: venueBId, profile_id: ownerB.userId, role: "owner", status: "active" },
        { venue_id: venueAId, profile_id: doorStaffA.userId, role: "door_staff", username: `door_${runSuffix.toLowerCase()}`, status: "active" },
        { venue_id: venueAId, profile_id: barStaffA.userId, role: "bar_staff", username: `bar_${runSuffix.toLowerCase()}`, status: "active" },
      ])
      .select("id, venue_id, role");
    if (memErr || !mems) throw new Error(`Error creando membresías: ${memErr?.message}`);

    doorMembershipAId = mems.find((m) => m.role === "door_staff")!.id;
    barMembershipAId = mems.find((m) => m.role === "bar_staff")!.id;

    // Producto en Boliche A y Boliche B
    const { data: pA, error: pAErr } = await admin
      .from("products")
      .insert({ venue_id: venueAId, name: "Fernet Test A", price_cents: 850000 })
      .select("id")
      .single();
    if (pAErr || !pA) throw new Error(`Error producto A: ${pAErr?.message}`);
    productAId = pA.id;

    await admin
      .from("products")
      .insert({ venue_id: venueBId, name: "Trago Secreto B", price_cents: 990000 });

    // Órdenes e ítems para Boliche A y Boliche B
    const { data: oA, error: oAErr } = await admin
      .from("orders")
      .insert({
        venue_id: venueAId,
        buyer_id: buyerClient.userId,
        payment_mode_snapshot: "centralized",
        gross_amount_cents: 2550000,
        status: "paid",
        idempotency_key: `idem-a-${runSuffix}`,
      })
      .select("id")
      .single();
    if (oAErr || !oA) throw new Error(`Error orden A: ${oAErr?.message}`);
    orderAId = oA.id;
    createdOrderIds.push(orderAId);

    const { data: oB, error: oBErr } = await admin
      .from("orders")
      .insert({
        venue_id: venueBId,
        buyer_id: ownerB.userId,
        payment_mode_snapshot: "centralized",
        gross_amount_cents: 1200000,
        status: "paid",
        idempotency_key: `idem-b-${runSuffix}`,
      })
      .select("id")
      .single();
    if (oBErr || !oB) throw new Error(`Error orden B: ${oBErr?.message}`);
    orderBId = oB.id;
    createdOrderIds.push(orderBId);

    const { data: itemsA, error: itemsAErr } = await admin
      .from("order_items")
      .insert([
        {
          venue_id: venueAId,
          order_id: orderAId,
          item_type: "ticket",
          item_ref_id: randomUUID(),
          event_date_snapshot: "2026-12-20",
          entry_window_snapshot: "23:30 - 02:30",
          snapshot_name: "Entrada VIP Test",
          unit_price_cents: 1000000,
          quantity_purchased: 2,
        },
        {
          venue_id: venueAId,
          order_id: orderAId,
          item_type: "product",
          item_ref_id: productAId,
          snapshot_name: "Fernet Test A",
          unit_price_cents: 850000,
          quantity_purchased: 1,
        },
      ])
      .select("id, item_type");
    if (itemsAErr || !itemsA) throw new Error(`Error items A: ${itemsAErr?.message}`);

    const ticketItem = itemsA.find((i) => i.item_type === "ticket")!;
    const productItem = itemsA.find((i) => i.item_type === "product")!;
    ticketOrderItemAId = ticketItem.id;

    // Emitir 2 QR para la entrada y 1 QR para la consumición
    const { data: qrs, error: qrErr } = await admin
      .from("qr_passes")
      .insert([
        {
          venue_id: venueAId,
          order_id: orderAId,
          order_item_id: ticketItem.id,
          buyer_id: buyerClient.userId,
          pass_type: "ticket",
          unit_index: 1,
          total_units_in_item: 2,
          label_snapshot: "Entrada VIP Test (1 de 2)",
          event_date_snapshot: "2026-12-20",
          entry_window_snapshot: "23:30 - 02:30",
          token_hash: `hash-t1-${runSuffix}-${"0".repeat(32)}`,
        },
        {
          venue_id: venueAId,
          order_id: orderAId,
          order_item_id: ticketItem.id,
          buyer_id: buyerClient.userId,
          pass_type: "ticket",
          unit_index: 2,
          total_units_in_item: 2,
          label_snapshot: "Entrada VIP Test (2 de 2)",
          event_date_snapshot: "2026-12-20",
          entry_window_snapshot: "23:30 - 02:30",
          token_hash: `hash-t2-${runSuffix}-${"0".repeat(32)}`,
        },
        {
          venue_id: venueAId,
          order_id: orderAId,
          order_item_id: productItem.id,
          buyer_id: buyerClient.userId,
          pass_type: "consumption",
          unit_index: 1,
          total_units_in_item: 1,
          label_snapshot: "Fernet Test A (1 de 1)",
          token_hash: `hash-c1-${runSuffix}-${"0".repeat(32)}`,
        },
      ])
      .select("id, pass_type");
    if (qrErr || !qrs) throw new Error(`Error qr_passes: ${qrErr?.message}`);

    ticketPassAId = qrs.find((q) => q.pass_type === "ticket")!.id;
    consumptionPassAId = qrs.find((q) => q.pass_type === "consumption")!.id;
  });

  afterAll(async () => {
    if (createdQrValidationIds.length > 0) {
      await admin.from("qr_validations").delete().in("id", createdQrValidationIds);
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

  it("verifica la existencia de las 20 tablas y PostGIS operativo", async () => {
    const tables = [
      "profiles",
      "global_settings",
      "venues",
      "venue_payment_settings",
      "venue_payment_mode_requests",
      "venue_memberships",
      "membership_permissions",
      "product_categories",
      "products",
      "event_templates",
      "events",
      "ticket_types",
      "presale_batches",
      "orders",
      "order_items",
      "qr_passes",
      "qr_validations",
      "venue_ledger_entries",
      "venue_payouts",
      "audit_logs",
    ];

    for (const table of tables) {
      const { error } = await admin.from(table).select("*").limit(1);
      expect(error, `Tabla faltante o inaccesible: ${table}`).toBeNull();
    }

    const { data: venueCheck, error: venueErr } = await admin
      .from("venues")
      .select("id, location")
      .eq("id", venueAId)
      .single();
    expect(venueErr).toBeNull();
    expect(venueCheck?.location).toBeTruthy();
  });

  it("cumple las restricciones de unicidad y rango en qr_passes", async () => {
    // Duplicar (order_item_id, unit_index=1) debe fallar por UNIQUE
    const { error: dupErr } = await admin.from("qr_passes").insert({
      venue_id: venueAId,
      order_id: orderAId,
      order_item_id: ticketOrderItemAId,
      buyer_id: buyerClient.userId,
      pass_type: "ticket",
      unit_index: 1,
      total_units_in_item: 2,
      label_snapshot: "Duplicado",
      token_hash: `hash-dup-${runSuffix}-${"0".repeat(32)}`,
    });
    expect(dupErr).not.toBeNull();

    // unit_index fuera de rango (3 > total_units_in_item=2) debe fallar por CHECK
    const { error: rangeErr } = await admin.from("qr_passes").insert({
      venue_id: venueAId,
      order_id: orderAId,
      order_item_id: ticketOrderItemAId,
      buyer_id: buyerClient.userId,
      pass_type: "ticket",
      unit_index: 3,
      total_units_in_item: 2,
      label_snapshot: "Fuera de rango",
      token_hash: `hash-rng-${runSuffix}-${"0".repeat(32)}`,
    });
    expect(rangeErr).not.toBeNull();

    // total_units_in_item distinto de quantity_purchased debe fallar por trigger
    const { error: qtyErr } = await admin.from("qr_passes").insert({
      venue_id: venueAId,
      order_id: orderAId,
      order_item_id: ticketOrderItemAId,
      buyer_id: buyerClient.userId,
      pass_type: "ticket",
      unit_index: 1,
      total_units_in_item: 5,
      label_snapshot: "Mismatch total",
      token_hash: `hash-qty-${runSuffix}-${"0".repeat(32)}`,
    });
    expect(qtyErr).not.toBeNull();
  });

  it("impide por RLS que el dueño de un boliche consulte o modifique datos de otro boliche", async () => {
    // Owner A SÍ ve órdenes de Boliche A, pero NO ve órdenes de Boliche B
    const { data: ordersA } = await ownerA.client.from("orders").select("id, venue_id");
    expect(ordersA?.some((o) => o.venue_id === venueAId)).toBe(true);
    expect(ordersA?.some((o) => o.venue_id === venueBId)).toBe(false);

    // Owner A NO ve venue_payment_settings de Boliche B
    const { data: payB } = await ownerA.client
      .from("venue_payment_settings")
      .select("venue_id")
      .eq("venue_id", venueBId);
    expect(payB ?? []).toHaveLength(0);

    // Owner A NO puede insertar productos en Boliche B
    const { error: crossInsertErr } = await ownerA.client
      .from("products")
      .insert({ venue_id: venueBId, name: "Inyección", price_cents: 100 });
    expect(crossInsertErr).not.toBeNull();

    // Owner A NO puede modificar comisiones ni habilitaciones propias en venue_payment_settings
    const { data: updatedPay } = await ownerA.client
      .from("venue_payment_settings")
      .update({ split_commission_bps: 100, split_enabled: true })
      .eq("venue_id", venueAId)
      .select("venue_id");
    expect(updatedPay ?? []).toHaveLength(0);
  });

  it("aísla validación QR entre Puerta y Barra y protege contra escalación de privilegios", async () => {
    // Personal de Puerta solo ve pass_type = 'ticket'
    const { data: doorVisible } = await doorStaffA.client
      .from("qr_passes")
      .select("id, pass_type");
    expect(doorVisible?.some((q) => q.id === ticketPassAId)).toBe(true);
    expect(doorVisible?.some((q) => q.id === consumptionPassAId)).toBe(false);

    // Personal de Barra solo ve pass_type = 'consumption'
    const { data: barVisible } = await barStaffA.client
      .from("qr_passes")
      .select("id, pass_type");
    expect(barVisible?.some((q) => q.id === consumptionPassAId)).toBe(true);
    expect(barVisible?.some((q) => q.id === ticketPassAId)).toBe(false);

    // Personal de Puerta NO puede insertar validación sobre una consumición
    const { error: wrongRoleErr } = await doorStaffA.client
      .from("qr_validations")
      .insert({
        venue_id: venueAId,
        qr_pass_id: consumptionPassAId,
        staff_membership_id: doorMembershipAId,
        staff_role_snapshot: "door_staff",
        result: "approved",
      });
    expect(wrongRoleErr).not.toBeNull();

    // Personal de Barra NO puede insertar validación sobre una entrada
    const { error: wrongBarRoleErr } = await barStaffA.client
      .from("qr_validations")
      .insert({
        venue_id: venueAId,
        qr_pass_id: ticketPassAId,
        staff_membership_id: barMembershipAId,
        staff_role_snapshot: "bar_staff",
        result: "approved",
      });
    expect(wrongBarRoleErr).not.toBeNull();

    // Personal de Puerta SÍ puede registrar validación sobre una entrada de su boliche
    const { data: okVal, error: okValErr } = await doorStaffA.client
      .from("qr_validations")
      .insert({
        venue_id: venueAId,
        qr_pass_id: ticketPassAId,
        staff_membership_id: doorMembershipAId,
        staff_role_snapshot: "door_staff",
        result: "approved",
      })
      .select("id")
      .single();
    expect(okValErr).toBeNull();
    if (okVal) createdQrValidationIds.push(okVal.id);

    // Ningún usuario normal puede auto-promoverse a superadmin
    const { error: escalateErr } = await buyerClient.client
      .from("profiles")
      .update({ global_role: "superadmin" })
      .eq("id", buyerClient.userId);
    expect(escalateErr).not.toBeNull();

    // Comprador solo ve sus propias órdenes
    const { data: buyerOrders } = await buyerClient.client
      .from("orders")
      .select("id");
    expect(buyerOrders?.some((o) => o.id === orderAId)).toBe(true);
    expect(buyerOrders?.some((o) => o.id === orderBId)).toBe(false);

    // Visitante anónimo no accede a tablas privadas ni operativas
    const anonClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: anonOrders } = await anonClient.from("orders").select("id");
    expect(anonOrders ?? []).toHaveLength(0);
    const { data: anonAudit } = await anonClient.from("audit_logs").select("id");
    expect(anonAudit ?? []).toHaveLength(0);
  });
});
