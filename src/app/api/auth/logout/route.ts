import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { recordAuditLog } from "@/modules/audit/service";
import { getAuthenticatedActor } from "@/modules/auth/server";

export async function POST(request: NextRequest) {
  const actor = await getAuthenticatedActor();
  if (actor) {
    const clientIp =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    const logoutAt = new Date().toISOString();

    await Promise.all(
      actor.security.memberships.map((m) =>
        recordAuditLog({
          venueId: m.venue_id,
          actorProfileId: actor.profile.id,
          actorRole: m.role,
          action: "staff_logout",
          entityType: "venue_memberships",
          entityId: m.id,
          ipAddress: clientIp,
          afterData: {
            username: m.username,
            staff_name: actor.profile.full_name ?? m.username ?? actor.profile.email,
            role: m.role,
            logout_at: logoutAt,
          },
        }),
      ),
    );
  }

  const supabase = await createSupabaseServerClient();
  if (supabase) {
    await supabase.auth.signOut();
  }
  return NextResponse.json({ ok: true });
}
