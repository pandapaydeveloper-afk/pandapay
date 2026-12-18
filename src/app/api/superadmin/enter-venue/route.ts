import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireSuperadminApi } from "@/modules/auth/api-guards";
import { SUPERADMIN_ADMIN_VENUE_COOKIE } from "@/modules/auth/server";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sanitizeAdminNext(raw: string | null): string {
  if (!raw || !raw.startsWith("/admin") || raw.startsWith("//")) {
    return "/admin";
  }
  return raw;
}

function relativeRedirect(path: string): NextResponse {
  return new NextResponse(null, {
    status: 307,
    headers: { Location: path },
  });
}

export async function GET(request: NextRequest) {
  const guard = await requireSuperadminApi();
  if (!guard.ok) {
    return relativeRedirect("/superadmin/login");
  }

  const venueId = request.nextUrl.searchParams.get("venueId")?.trim() ?? "";
  const nextPath = sanitizeAdminNext(request.nextUrl.searchParams.get("next"));

  if (!UUID_REGEX.test(venueId)) {
    return relativeRedirect("/superadmin");
  }

  const admin = createSupabaseAdminClient();
  const { data: venue } = await admin
    .from("venues")
    .select("id")
    .eq("id", venueId)
    .maybeSingle();

  if (!venue) {
    return relativeRedirect("/superadmin");
  }

  const response = relativeRedirect(nextPath);
  response.cookies.set(SUPERADMIN_ADMIN_VENUE_COOKIE, venueId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  return response;
}

export async function POST(request: NextRequest) {
  const guard = await requireSuperadminApi();
  if (!guard.ok) return guard.response;

  const body = (await request.json().catch(() => ({}))) as {
    venueId?: string;
  };
  const venueId = (body.venueId ?? "").trim();

  if (!UUID_REGEX.test(venueId)) {
    return NextResponse.json({ error: "Boliche inválido." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data: venue } = await admin
    .from("venues")
    .select("id")
    .eq("id", venueId)
    .maybeSingle();

  if (!venue) {
    return NextResponse.json(
      { error: "Boliche no encontrado." },
      { status: 404 },
    );
  }

  const response = NextResponse.json({ ok: true, venueId });
  response.cookies.set(SUPERADMIN_ADMIN_VENUE_COOKIE, venueId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  return response;
}
