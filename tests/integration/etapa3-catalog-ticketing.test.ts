/**
 * Suite real contra Supabase para validar flujos de Etapa 3:
 * - Búsqueda PostGIS por cercanía (search_nearby_venues) excluyendo boliches suspendidos
 * - Permiso granular prices.edit vs products.manage en PostgreSQL RLS
 * - Unicidad de fechas recurrentes (template_id, event_date) y límite de stock en preventas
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

describe("Etapa 3 — Integración real PostGIS Cercanía, Catálogo, Eventos y Preventas", () => {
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

  let nearVenueId = "";
  let farVenueId = "";
  let suspendedVenueId = "";
  let priceManagerId = "";
  let priceManagerClient!: SupabaseClient;
  let nearProductId = "";

  beforeAll(async () => {
    const pass = `PandaE3!${suffix}`;
    const mgrRes = await admin.auth.admin.createUser({
      email: `e3-pricemgr-${suffix}@test.pandapay.local`,
      password: pass,
      email_confirm: true,
      user_metadata: { full_name: "Price Manager E3" },
    });
    if (!mgrRes.data.user) throw new Error("Error creando manager E3.");
    priceManagerId = mgrRes.data.user.id;
    createdUserIds.push(priceManagerId);

    // 3 boliches: cercano (Palermo ~200m), lejano (La Plata ~55km) y suspendido cercano
    const { data: venuesData, error: vErr } = await admin
      .from("venues")
      .insert([
        {
          name: `Club Cerca ${suffix}`,
          slug: `club-cerca-${suffix.toLowerCase()}`,
          venue_code: `E3N${suffix.slice(0, 5)}`,
          city: "Palermo",
          location: "SRID=4326;POINT(-58.4316 -34.5885)",
          status: "active",
        },
        {
          name: `Club Lejos ${suffix}`,
          slug: `club-lejos-${suffix.toLowerCase()}`,
          venue_code: `E3F${suffix.slice(0, 5)}`,
          city: "La Plata",
          location: "SRID=4326;POINT(-57.9545 -34.9214)",
          status: "active",
        },
        {
          name: `Club Suspendido ${suffix}`,
          slug: `club-susp-${suffix.toLowerCase()}`,
          venue_code: `E3S${suffix.slice(0, 5)}`,
          city: "Palermo",
          location: "SRID=4326;POINT(-58.4315 -34.5884)",
          status: "suspended",
        },
      ])
      .select("id, name");

    if (vErr || !venuesData) throw new Error(`Error venues E3: ${vErr?.message}`);
    nearVenueId = venuesData.find((v) => v.name.startsWith("Club Cerca"))!.id;
    farVenueId = venuesData.find((v) => v.name.startsWith("Club Lejos"))!.id;
    suspendedVenueId = venuesData.find((v) => v.name.startsWith("Club Suspendido"))!.id;
    createdVenueIds.push(nearVenueId, farVenueId, suspendedVenueId);

    const { data: prod } = await admin
      .from("products")
      .insert({ venue_id: nearVenueId, name: "Gin E3", price_cents: 900000 })
      .select("id")
      .single();
    nearProductId = prod!.id;

    // Encargado con SOLO permiso 'prices.edit' en nearVenueId
    const { data: mem } = await admin
      .from("venue_memberships")
      .insert({
        venue_id: nearVenueId,
        profile_id: priceManagerId,
        role: "manager",
        status: "active",
      })
      .select("id")
      .single();

    await admin.from("membership_permissions").insert({
      venue_id: nearVenueId,
      membership_id: mem!.id,
      permission_key: "prices.edit",
    });

    priceManagerClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    await priceManagerClient.auth.signInWithPassword({
      email: `e3-pricemgr-${suffix}@test.pandapay.local`,
      password: pass,
    });
  });

  afterAll(async () => {
    if (createdVenueIds.length > 0) {
      await admin.from("venues").delete().in("id", createdVenueIds);
    }
    if (createdUserIds.length > 0) {
      await Promise.all(
        createdUserIds.map((uid) => admin.auth.admin.deleteUser(uid)),
      );
    }
  });

  it("busca boliches activos por cercanía PostGIS ordenados por distancia y oculta suspendidos", async () => {
    const anonClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data, error } = await anonClient.rpc("search_nearby_venues", {
      p_lat: -34.5880,
      p_lng: -58.4310,
      p_radius_meters: 100000,
      p_search: suffix,
      p_only_within_radius: true,
    });

    expect(error).toBeNull();
    const ids = (data ?? []).map((row: { id: string }) => row.id);
    expect(ids).toContain(nearVenueId);
    expect(ids).toContain(farVenueId);
    expect(ids).not.toContain(suspendedVenueId);
    expect(ids.indexOf(nearVenueId)).toBeLessThan(ids.indexOf(farVenueId));

    // Visitante anónimo también puede leer catálogo público de boliche activo, pero no de suspendido
    const { data: anonProds, error: anonProdErr } = await anonClient
      .from("products")
      .select("id")
      .eq("venue_id", nearVenueId);
    expect(anonProdErr).toBeNull();
    expect(anonProds?.some((p) => p.id === nearProductId)).toBe(true);
  });

  it("permite a encargado con prices.edit modificar precio pero no crear productos ni tocar otro boliche", async () => {
    // SÍ puede actualizar precio de un producto de su boliche
    const { error: priceOk } = await priceManagerClient
      .from("products")
      .update({ price_cents: 950000 })
      .eq("id", nearProductId);
    expect(priceOk).toBeNull();

    // NO puede crear un producto nuevo (no tiene products.manage)
    const { error: insertDenied } = await priceManagerClient
      .from("products")
      .insert({ venue_id: nearVenueId, name: "Nuevo Bloqueado", price_cents: 100 });
    expect(insertDenied).not.toBeNull();

    // NO puede crear productos en farVenueId
    const { error: crossDenied } = await priceManagerClient
      .from("products")
      .insert({ venue_id: farVenueId, name: "Cross Tenant", price_cents: 100 });
    expect(crossDenied).not.toBeNull();
  });

  it("impide duplicar fechas recurrentes y exceder el stock total en tandas de preventa", async () => {
    const { data: tpl } = await admin
      .from("event_templates")
      .insert({
        venue_id: nearVenueId,
        name: "Sábados E3",
        day_of_week: 6,
        release_mode: "weekly",
        advance_days: 7,
        default_doors_open_time: "23:30",
        default_doors_close_time: "05:00",
      })
      .select("id")
      .single();

    const { data: ev } = await admin
      .from("events")
      .insert({
        venue_id: nearVenueId,
        template_id: tpl!.id,
        title: "Sábados E3",
        event_date: "2026-12-26",
        doors_open_at: "2026-12-26T23:30:00-03:00",
        doors_close_at: "2026-12-27T05:00:00-03:00",
        status: "published",
      })
      .select("id")
      .single();

    // Duplicar (template_id, event_date) debe fallar por idx_events_unique_template_date
    const { error: dupDateErr } = await admin.from("events").insert({
      venue_id: nearVenueId,
      template_id: tpl!.id,
      title: "Sábados E3 Duplicado",
      event_date: "2026-12-26",
      doors_open_at: "2026-12-26T23:30:00-03:00",
      doors_close_at: "2026-12-27T05:00:00-03:00",
      status: "published",
    });
    expect(dupDateErr).not.toBeNull();

    const { data: tt } = await admin
      .from("ticket_types")
      .insert({
        venue_id: nearVenueId,
        event_id: ev!.id,
        name: "General",
        total_capacity: 100,
        entry_valid_from: "2026-12-26T23:30:00-03:00",
        entry_valid_until: "2026-12-27T02:30:00-03:00",
      })
      .select("id")
      .single();

    // Exceder stock_total con stock_reserved + stock_sold debe fallar por CHECK
    const { error: stockErr } = await admin.from("presale_batches").insert({
      venue_id: nearVenueId,
      ticket_type_id: tt!.id,
      name: "Preventa 1",
      batch_order: 1,
      price_cents: 1000000,
      stock_total: 50,
      stock_reserved: 30,
      stock_sold: 25,
      starts_at: "2026-12-01T00:00:00Z",
      ends_at: "2026-12-27T02:30:00Z",
    });
    expect(stockErr).not.toBeNull();
  });
});
