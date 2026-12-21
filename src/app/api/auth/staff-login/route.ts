import { NextResponse, type NextRequest } from "next/server";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { recordAuditLog } from "@/modules/audit/service";
import {
  buildInternalStaffEmail,
  getStaffLandingPath,
  isValidInternalUsername,
  isValidVenueCode,
} from "@/modules/auth/contracts";
import type { StaffOperationalRole } from "@/types/domain";

const GENERIC_AUTH_ERROR =
  "Código de boliche, usuario o contraseña inválidos, o cuenta suspendida.";

export async function POST(request: NextRequest) {
  let body: { venueCode?: string; username?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }

  const venueCode = (body.venueCode ?? "").trim().toUpperCase();
  const username = (body.username ?? "").trim().toLowerCase();
  const password = body.password ?? "";

  if (
    !isValidVenueCode(venueCode) ||
    !isValidInternalUsername(username) ||
    password.length < 6
  ) {
    return NextResponse.json({ error: GENERIC_AUTH_ERROR }, { status: 400 });
  }

  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const rate = checkRateLimit(
    `staff-login:${clientIp}:${venueCode}:${username}`,
    10,
    5 * 60 * 1000,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error:
          "Demasiados intentos fallidos. Esperá unos minutos antes de volver a intentar.",
      },
      { status: 429 },
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase no está configurado en este entorno." },
      { status: 503 },
    );
  }

  const admin = createSupabaseAdminClient();

  const { data: venue } = await admin
    .from("venues")
    .select("id, status")
    .eq("venue_code", venueCode)
    .maybeSingle();

  if (!venue || venue.status !== "active") {
    return NextResponse.json({ error: GENERIC_AUTH_ERROR }, { status: 401 });
  }

  const { data: membership } = await admin
    .from("venue_memberships")
    .select("id, profile_id, role, username, status")
    .eq("venue_id", venue.id)
    .ilike("username", username)
    .maybeSingle();

  if (
    !membership ||
    membership.status !== "active" ||
    (membership.role !== "door_staff" && membership.role !== "bar_staff")
  ) {
    return NextResponse.json({ error: GENERIC_AUTH_ERROR }, { status: 401 });
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("is_active, full_name")
    .eq("id", membership.profile_id)
    .maybeSingle();

  if (!profile?.is_active) {
    return NextResponse.json({ error: GENERIC_AUTH_ERROR }, { status: 401 });
  }

  const internalEmail = buildInternalStaffEmail(venue.id, username);
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: internalEmail,
    password,
  });

  if (signInError) {
    return NextResponse.json({ error: GENERIC_AUTH_ERROR }, { status: 401 });
  }

  const role = membership.role as StaffOperationalRole;
  await recordAuditLog({
    venueId: venue.id,
    actorProfileId: membership.profile_id,
    actorRole: role,
    action: "staff_login",
    entityType: "venue_memberships",
    entityId: membership.id,
    ipAddress: clientIp,
    afterData: {
      username: membership.username,
      staff_name: profile.full_name ?? membership.username,
      role,
      login_at: new Date().toISOString(),
    },
  });

  return NextResponse.json({
    ok: true,
    role,
    redirectTo: getStaffLandingPath(role),
  });
}
