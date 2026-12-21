import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordQrConsumptionAudit } from "@/modules/audit/service";
import { getAuthenticatedActor } from "@/modules/auth/server";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function executeBarQrAction(
  request: NextRequest,
  options: {
    rateKeyPrefix: string;
    rpcName:
      | "confirm_bar_qr_delivery_atomic"
      | "cancel_bar_qr_preparation_atomic";
  },
): Promise<NextResponse> {
  const actor = await getAuthenticatedActor();
  if (!actor) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  const barMembership = actor.security.memberships.find(
    (m) => m.role === "bar_staff",
  );
  if (!barMembership) {
    return NextResponse.json(
      { error: "Operación exclusiva para personal operativo de barra." },
      { status: 403 },
    );
  }

  const rate = checkRateLimit(
    `${options.rateKeyPrefix}:${barMembership.id}`,
    120,
    60 * 1000,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Límite temporal de operaciones alcanzado." },
      { status: 429 },
    );
  }

  let body: { qrPassId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const qrPassId = (body.qrPassId ?? "").trim();
  if (!UUID_REGEX.test(qrPassId)) {
    return NextResponse.json(
      { error: "Identificador de consumición inválido." },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.rpc(options.rpcName, {
    p_qr_pass_id: qrPassId,
    p_staff_membership_id: barMembership.id,
    p_staff_venue_id: barMembership.venue_id,
    p_staff_role: "bar_staff",
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const resObj = data as { approved?: boolean; pickup_pin?: string } | null;
  if (
    options.rpcName === "confirm_bar_qr_delivery_atomic" &&
    resObj?.approved
  ) {
    await recordQrConsumptionAudit({
      qrPassId,
      venueId: barMembership.venue_id,
      staffProfileId: actor.profile.id,
      staffRole: "bar_staff",
      staffUsername: barMembership.username,
      staffName: actor.profile.full_name,
      pickupPin: resObj.pickup_pin ?? null,
    });
  }

  return NextResponse.json(data);
}
