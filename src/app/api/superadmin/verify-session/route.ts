import { NextResponse } from "next/server";
import { isSuperadminActor } from "@/lib/permissions/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAuthenticatedActor } from "@/modules/auth/server";

/**
 * Verifica que la sesión recién iniciada pertenezca al único Superadministrador.
 * Si es cualquier otro usuario, cierra la sesión inmediatamente.
 */
export async function POST() {
  const actor = await getAuthenticatedActor();
  if (!actor || !isSuperadminActor(actor.security)) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    return NextResponse.json(
      { error: "Esta cuenta no posee privilegios de Superadministrador." },
      { status: 403 },
    );
  }

  return NextResponse.json({ ok: true });
}
