/**
 * Suite real contra Supabase para validar flujos de Etapa 2:
 * - Autenticación interna de staff (código de boliche + usuario + contraseña sin email personal)
 * - Permisos por checkboxes de Encargados aplicados en PostgreSQL RLS
 * - Solicitud de cambio de modalidad de Dueño -> aprobación (simulada vía service_role) + auditoría automática
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildInternalStaffEmail } from "@/modules/auth/contracts";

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

describe("Etapa 2 — Integración real Auth interna, Checkboxes RLS y Solicitudes de Modalidad", () => {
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

  let venueId = "";
  let ownerId = "";
  let managerId = "";
  let managerMembershipId = "";
  let staffUserId = "";
  let ownerClient!: SupabaseClient;
  let managerClient!: SupabaseClient;

  const staffUsername = `barra_${suffix.toLowerCase()}`;
  const staffPassword = `StaffPass!${suffix}`;

  beforeAll(async () => {
    const pass = `PandaE2!${suffix}`;

    const [ownerRes, managerRes] = await Promise.all([
      admin.auth.admin.createUser({
        email: `e2-owner-${suffix}@test.pandapay.local`,
        password: pass,
        email_confirm: true,
        user_metadata: { full_name: "Dueño E2" },
      }),
      admin.auth.admin.createUser({
        email: `e2-mgr-${suffix}@test.pandapay.local`,
        password: pass,
        email_confirm: true,
        user_metadata: { full_name: "Encargado E2" },
      }),
    ]);

    if (!ownerRes.data.user || !managerRes.data.user) {
      throw new Error("No se pudieron crear usuarios base de Etapa 2.");
    }
    ownerId = ownerRes.data.user.id;
    managerId = managerRes.data.user.id;
    createdUserIds.push(ownerId, managerId);

    const { data: venue, error: vErr } = await admin
      .from("venues")
      .insert({
        name: `Etapa2 Club ${suffix}`,
        slug: `etapa2-club-${suffix.toLowerCase()}`,
        venue_code: `E2V${suffix.slice(0, 5)}`,
        status: "active",
      })
      .select("id")
      .single();
    if (vErr || !venue) throw new Error(`Error venue E2: ${vErr?.message}`);
    venueId = venue.id;
    createdVenueIds.push(venueId);

    // Crear staff interno sin email real usando buildInternalStaffEmail
    const staffAuth = await admin.auth.admin.createUser({
      email: buildInternalStaffEmail(venueId, staffUsername),
      password: staffPassword,
      email_confirm: true,
      user_metadata: { full_name: "Bartender E2", is_internal_staff: true },
    });
    if (!staffAuth.data.user) throw new Error("Error creando staff interno E2.");
    staffUserId = staffAuth.data.user.id;
    createdUserIds.push(staffUserId);

    const { data: mems, error: memErr } = await admin
      .from("venue_memberships")
      .insert([
        { venue_id: venueId, profile_id: ownerId, role: "owner", status: "active" },
        { venue_id: venueId, profile_id: managerId, role: "manager", status: "active" },
        {
          venue_id: venueId,
          profile_id: staffUserId,
          role: "bar_staff",
          username: staffUsername,
          status: "active",
        },
      ])
      .select("id, role");
    if (memErr || !mems) throw new Error(`Error memberships E2: ${memErr?.message}`);
    managerMembershipId = mems.find((m) => m.role === "manager")!.id;

    // Otorgar únicamente el checkbox 'sales.view' al encargado inicialmente
    await admin.from("membership_permissions").insert({
      venue_id: venueId,
      membership_id: managerMembershipId,
      permission_key: "sales.view",
      granted_by: ownerId,
    });

    ownerClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    managerClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    await Promise.all([
      ownerClient.auth.signInWithPassword({
        email: `e2-owner-${suffix}@test.pandapay.local`,
        password: pass,
      }),
      managerClient.auth.signInWithPassword({
        email: `e2-mgr-${suffix}@test.pandapay.local`,
        password: pass,
      }),
    ]);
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

  it("permite autenticar staff interno con su identificador interno sin email personal", async () => {
    const staffClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data, error } = await staffClient.auth.signInWithPassword({
      email: buildInternalStaffEmail(venueId, staffUsername),
      password: staffPassword,
    });
    expect(error).toBeNull();
    expect(data.user?.id).toBe(staffUserId);
  });

  it("aplica dinámicamente los checkboxes de Encargado en RLS", async () => {
    // Sin products.manage, el encargado NO puede crear productos
    const { error: prodDenied } = await managerClient
      .from("products")
      .insert({ venue_id: venueId, name: "No autorizado", price_cents: 100 });
    expect(prodDenied).not.toBeNull();

    // Sin audits.view, el encargado NO lee audit_logs del boliche
    const { data: auditBefore } = await managerClient
      .from("audit_logs")
      .select("id")
      .eq("venue_id", venueId);
    expect(auditBefore ?? []).toHaveLength(0);

    // El dueño activa el checkbox 'products.manage'
    const { error: grantErr } = await ownerClient
      .from("membership_permissions")
      .insert({
        venue_id: venueId,
        membership_id: managerMembershipId,
        permission_key: "products.manage",
        granted_by: ownerId,
      });
    expect(grantErr).toBeNull();

    // Ahora el encargado SÍ puede crear un producto en su boliche
    const { error: prodAllowed } = await managerClient
      .from("products")
      .insert({ venue_id: venueId, name: "Fernet Autorizado", price_cents: 800000 });
    expect(prodAllowed).toBeNull();
  });

  it("mantiene la modalidad activa hasta que Superadmin aprueba y audita automáticamente", async () => {
    // Habilitar Split como alternativa en el boliche (operación exclusiva Superadmin / service_role)
    await admin
      .from("venue_payment_settings")
      .update({ split_enabled: true, split_commission_bps: 500 })
      .eq("venue_id", venueId);

    // El dueño solicita cambiar de centralized -> split
    const { data: reqRow, error: reqErr } = await ownerClient
      .from("venue_payment_mode_requests")
      .insert({
        venue_id: venueId,
        previous_mode: "centralized",
        requested_mode: "split",
        requested_by: ownerId,
        reason: "Prueba de cambio",
        status: "pending",
      })
      .select("id, status")
      .single();
    expect(reqErr).toBeNull();
    expect(reqRow?.status).toBe("pending");

    // Mientras está pendiente, active_mode sigue siendo 'centralized'
    const { data: settingsPending } = await ownerClient
      .from("venue_payment_settings")
      .select("active_mode")
      .eq("venue_id", venueId)
      .single();
    expect(settingsPending?.active_mode).toBe("centralized");

    // El dueño NO puede auto-aprobar la solicitud por RLS
    const { data: ownerApproveAttempt } = await ownerClient
      .from("venue_payment_mode_requests")
      .update({
        status: "approved",
        reviewed_by: ownerId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", reqRow!.id)
      .select("id");
    expect(ownerApproveAttempt ?? []).toHaveLength(0);

    // Aprobación por Superadmin / servidor activa 'split' y dispara auditoría
    const { error: approveErr } = await admin
      .from("venue_payment_mode_requests")
      .update({
        status: "approved",
        reviewed_by: ownerId,
        reviewed_at: new Date().toISOString(),
        review_note: "Aprobado en test",
      })
      .eq("id", reqRow!.id);
    expect(approveErr).toBeNull();

    const { data: settingsAfter } = await admin
      .from("venue_payment_settings")
      .select("active_mode")
      .eq("venue_id", venueId)
      .single();
    expect(settingsAfter?.active_mode).toBe("split");

    const { data: audits } = await admin
      .from("audit_logs")
      .select("action")
      .eq("venue_id", venueId)
      .eq("entity_id", reqRow!.id);
    const actions = (audits ?? []).map((a) => a.action as string);
    expect(actions).toContain("payment_mode_change_requested");
    expect(actions).toContain("payment_mode_change_approved");
  });
});
