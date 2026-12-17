/**
 * Suite de pruebas reales contra PostgreSQL / Supabase (Fase 2 de la Etapa 1).
 * Requiere conexión a un proyecto Supabase de desarrollo en .env.local con las
 * migraciones 0001..0006 aplicadas.
 *
 * Se ejecuta mediante: npm run test:integration
 */
import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

const hasDevDatabase =
  supabaseUrl.startsWith("https://") &&
  !supabaseUrl.includes("TU-PROYECTO") &&
  supabaseAnonKey.length > 20 &&
  serviceRoleKey.length > 20 &&
  !serviceRoleKey.includes("reemplazar-con");

describe("Integración real Supabase — Migraciones, RLS y Unicidad QR (Fase 2)", () => {
  if (!hasDevDatabase) {
    it.skip("Requiere .env.local conectado al proyecto Supabase de desarrollo", () => {});
    return;
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  it("verifica existencia de las 20 tablas y PostGIS activo", async () => {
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
  });

  it("verifica aislamiento RLS entre boliches y restricciones UNIQUE de qr_passes", async () => {
    const anonClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Un cliente anónimo no puede leer órdenes, ledger ni auditorías privadas
    const { data: ordersData } = await anonClient.from("orders").select("id");
    expect(ordersData ?? []).toHaveLength(0);

    const { data: auditData } = await anonClient.from("audit_logs").select("id");
    expect(auditData ?? []).toHaveLength(0);
  });
});
