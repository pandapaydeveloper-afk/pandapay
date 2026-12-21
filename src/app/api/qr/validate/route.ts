import { NextResponse, type NextRequest } from "next/server";
import { hashQrToken, parseQrRawToken } from "@/lib/security/qr-token";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordQrConsumptionAudit } from "@/modules/audit/service";
import { getAuthenticatedActor } from "@/modules/auth/server";

export async function POST(request: NextRequest) {
  const actor = await getAuthenticatedActor();
  if (!actor) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  const staffMembership = actor.security.memberships.find(
    (m) => m.role === "door_staff" || m.role === "bar_staff",
  );
  if (!staffMembership) {
    return NextResponse.json(
      { error: "Acceso exclusivo para personal operativo de puerta o barra." },
      { status: 403 },
    );
  }

  const rate = checkRateLimit(
    `qr-validate:${staffMembership.id}`,
    90,
    60 * 1000,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Límite temporal de escaneos alcanzado. Esperá unos segundos." },
      { status: 429 },
    );
  }

  let body: { token?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const rawToken = (body.token ?? "").trim();
  const parsed = parseQrRawToken(rawToken);
  if (!parsed) {
    return NextResponse.json(
      {
        approved: false,
        result: "rejected_not_found",
        message: "Formato de código QR inválido para PandaPay.",
      },
      { status: 200 },
    );
  }

  const tokenHash = hashQrToken(rawToken);
  const admin = createSupabaseAdminClient();

  const { data, error } = await admin.rpc("validate_qr_pass_atomic", {
    p_token_hash: tokenHash,
    p_staff_membership_id: staffMembership.id,
    p_staff_venue_id: staffMembership.venue_id,
    p_staff_role: staffMembership.role,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const resObj = data as {
    approved?: boolean;
    stage?: string;
    qr_pass_id?: string;
  } | null;

  if (
    resObj?.approved &&
    resObj.stage === "used" &&
    resObj.qr_pass_id
  ) {
    await recordQrConsumptionAudit({
      qrPassId: resObj.qr_pass_id,
      venueId: staffMembership.venue_id,
      staffProfileId: actor.profile.id,
      staffRole: staffMembership.role,
      staffUsername: staffMembership.username,
      staffName: actor.profile.full_name,
    });
  }

  return NextResponse.json(data);
}
