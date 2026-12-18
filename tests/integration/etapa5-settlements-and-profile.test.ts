import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const shouldRun = Boolean(supabaseUrl && serviceRoleKey);

describe.skipIf(!shouldRun)(
  "Etapa 5 + Registro DNI/Edad — Liquidaciones Centralizadas y Perfil Obligatorio",
  () => {
    const admin = createClient(supabaseUrl!, serviceRoleKey!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const suffix = randomUUID().slice(0, 8);
    const createdUserIds: string[] = [];
    const createdVenueIds: string[] = [];
    const createdOrderIds: string[] = [];

    let superadminId = "";
    let buyerId = "";
    let venueId = "";

    beforeAll(async () => {
      const [saRes, buyerRes] = await Promise.all([
        admin.auth.admin.createUser({
          email: `sa-e5-${suffix}@test.pandapay.local`,
          password: "TestPassword123!",
          email_confirm: true,
        }),
        admin.auth.admin.createUser({
          email: `buyer-e5-${suffix}@test.pandapay.local`,
          password: "TestPassword123!",
          email_confirm: true,
          user_metadata: {
            full_name: "Cliente E5 Test",
            age: 25,
            dni: "39444555",
          },
        }),
      ]);

      if (!saRes.data.user || !buyerRes.data.user) {
        throw new Error("No se pudieron crear usuarios de prueba E5.");
      }

      superadminId = saRes.data.user.id;
      buyerId = buyerRes.data.user.id;
      createdUserIds.push(superadminId, buyerId);

      const { data: venue } = await admin
        .from("venues")
        .insert({
          name: `Club E5 ${suffix}`,
          slug: `club-e5-${suffix}`,
          venue_code: `E5${suffix.slice(0, 5).toUpperCase()}`,
          status: "active",
        })
        .select("id")
        .single();

      if (!venue) throw new Error("No se pudo crear boliche E5.");
      venueId = venue.id;
      createdVenueIds.push(venueId);
    });

    afterAll(async () => {
      if (createdVenueIds.length > 0) {
        await admin
          .from("venue_ledger_entries")
          .delete()
          .in("venue_id", createdVenueIds);
        await admin
          .from("venue_payouts")
          .delete()
          .in("venue_id", createdVenueIds);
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

    it("persiste age y dni desde user_metadata al crear el usuario y rechaza DNI o edad inválidos", async () => {
      const { data: profile, error } = await admin
        .from("profiles")
        .select("full_name, age, dni")
        .eq("id", buyerId)
        .single();

      expect(error).toBeNull();
      expect(profile?.full_name).toBe("Cliente E5 Test");
      expect(profile?.age).toBe(25);
      expect(profile?.dni).toBe("39444555");

      const { error: badAgeErr } = await admin
        .from("profiles")
        .update({ age: 16 })
        .eq("id", buyerId);
      expect(badAgeErr).not.toBeNull();

      const { error: badDniErr } = await admin
        .from("profiles")
        .update({ dni: "abc" })
        .eq("id", buyerId);
      expect(badDniErr).not.toBeNull();
    });

    it("liquida atómicamente saldo centralizado pendiente y evita doble liquidación", async () => {
      const { data: order, error: ordErr } = await admin
        .from("orders")
        .insert({
          venue_id: venueId,
          buyer_id: buyerId,
          payment_mode_snapshot: "centralized",
          gross_amount_cents: 100000,
          mp_fee_cents: 4000,
          mp_charges_cents: 0,
          platform_fee_cents: 0,
          net_venue_cents: 96000,
          status: "paid",
          idempotency_key: `e5-ord-${suffix}`,
        })
        .select("id")
        .single();

      expect(ordErr).toBeNull();
      createdOrderIds.push(order!.id);

      const { error: ledgerErr } = await admin
        .from("venue_ledger_entries")
        .insert({
          venue_id: venueId,
          order_id: order!.id,
          payment_mode: "centralized",
          entry_type: "sale_credit",
          gross_cents: 100000,
          mp_fee_cents: 4000,
          mp_charges_cents: 0,
          platform_fee_cents: 0,
          net_to_venue_cents: 96000,
          settlement_status: "pending_transfer",
        });

      expect(ledgerErr).toBeNull();

      const { data: payoutRes, error: payoutErr } = await admin.rpc(
        "register_centralized_payout",
        {
          p_venue_id: venueId,
          p_superadmin_id: superadminId,
          p_transfer_reference: `TRF-${suffix}`,
          p_receipt_url: `venues/${venueId}/payouts/test.pdf`,
          p_notes: "Prueba integración Etapa 5",
        },
      );

      expect(payoutErr).toBeNull();
      const settled = payoutRes as {
        total_transferred_cents: number;
        entries_settled: number;
      };
      expect(settled.total_transferred_cents).toBe(96000);
      expect(settled.entries_settled).toBe(1);

      // Segundo intento inmediato debe fallar porque ya no hay saldo pendiente
      const { error: doublePayErr } = await admin.rpc(
        "register_centralized_payout",
        {
          p_venue_id: venueId,
          p_superadmin_id: superadminId,
          p_transfer_reference: `TRF-DUP-${suffix}`,
        },
      );
      expect(doublePayErr).not.toBeNull();
    });
  },
);
