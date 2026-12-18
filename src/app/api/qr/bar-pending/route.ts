import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedActor } from "@/modules/auth/server";

export interface BarPendingDrinkItem {
  qrPassId: string;
  label: string;
  pickupPin: string | null;
  customerName: string;
  preparingStartedAt: string | null;
}

export async function GET() {
  const actor = await getAuthenticatedActor();
  if (!actor) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  const barMembership = actor.security.memberships.find(
    (m) => m.role === "bar_staff",
  );
  if (!barMembership) {
    return NextResponse.json(
      { error: "Acceso exclusivo para personal de barra." },
      { status: 403 },
    );
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("qr_passes")
    .select(
      "id, label_snapshot, pickup_pin, preparing_started_at, profiles!qr_passes_buyer_id_fkey(full_name)",
    )
    .eq("venue_id", barMembership.venue_id)
    .eq("pass_type", "consumption")
    .eq("status", "preparing")
    .order("preparing_started_at", { ascending: true })
    .limit(30);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const items: BarPendingDrinkItem[] = (data ?? []).map((row) => {
    const profileObj = row.profiles as unknown as {
      full_name?: string | null;
    } | null;
    return {
      qrPassId: row.id as string,
      label: row.label_snapshot as string,
      pickupPin: (row.pickup_pin as string | null) ?? null,
      customerName: profileObj?.full_name?.trim() || "Cliente PandaPay",
      preparingStartedAt: (row.preparing_started_at as string | null) ?? null,
    };
  });

  return NextResponse.json({ items });
}
