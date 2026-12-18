import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function sanitizeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/explorar";
  }
  return raw;
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const nextPath = sanitizeNextPath(searchParams.get("next"));

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=missing_code`);
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.redirect(`${origin}/login?error=supabase_not_configured`);
  }

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
  }

  // Resolver destino natural según rol si no pidió una ruta específica
  if (nextPath !== "/explorar") {
    return NextResponse.redirect(`${origin}${nextPath}`);
  }

  const admin = createSupabaseAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("global_role")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profile?.global_role === "superadmin") {
    return NextResponse.redirect(`${origin}/superadmin`);
  }

  const { data: memberships } = await admin
    .from("venue_memberships")
    .select("role")
    .eq("profile_id", data.user.id)
    .eq("status", "active");

  const roles = (memberships ?? []).map((m) => m.role as string);
  if (roles.includes("owner") || roles.includes("manager")) {
    return NextResponse.redirect(`${origin}/admin`);
  }
  if (roles.includes("door_staff")) {
    return NextResponse.redirect(`${origin}/staff/door`);
  }
  if (roles.includes("bar_staff")) {
    return NextResponse.redirect(`${origin}/staff/bar`);
  }

  return NextResponse.redirect(`${origin}/explorar`);
}
