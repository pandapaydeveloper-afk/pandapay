import { NextResponse, type NextRequest } from "next/server";
import { updateSupabaseSession } from "@/lib/supabase/middleware";

const LANDING_HOSTS = new Set(["paypanda.online", "www.paypanda.online"]);

export async function middleware(request: NextRequest) {
  const rawHost =
    request.headers.get("x-forwarded-host") ??
    request.headers.get("host") ??
    request.nextUrl.hostname;
  const firstHost = rawHost.split(",")[0] ?? "";
  const hostHeader = (firstHost.trim().toLowerCase().split(":")[0] ?? "").trim();

  if (LANDING_HOSTS.has(hostHeader) && request.nextUrl.pathname === "/") {
    return NextResponse.rewrite(new URL("/landing", request.url));
  }

  return updateSupabaseSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js|brand/|icons/|manifest\\.webmanifest|api/health|api/webhooks/|api/cron/|api/venues/).*)",
  ],
};
