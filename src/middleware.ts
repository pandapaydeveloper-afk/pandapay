import type { NextRequest } from "next/server";
import { updateSupabaseSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  return updateSupabaseSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js|brand/|icons/|manifest\\.webmanifest|api/health|api/webhooks/|api/cron/|api/venues/).*)",
  ],
};
