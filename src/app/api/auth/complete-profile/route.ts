import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateClientIdentityProfile } from "@/modules/auth/contracts";
import { getAuthenticatedActor } from "@/modules/auth/server";

export async function POST(request: NextRequest) {
  const actor = await getAuthenticatedActor();
  if (!actor) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  let body: { fullName?: string; age?: number | string; dni?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const validation = validateClientIdentityProfile({
    fullName: body.fullName ?? "",
    age: body.age ?? "",
    dni: body.dni ?? "",
  });

  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("profiles")
    .update({
      full_name: validation.data.fullName,
      age: validation.data.age,
      dni: validation.data.dni,
    })
    .eq("id", actor.profile.id);

  if (error) {
    return NextResponse.json(
      { error: `No se pudo guardar tu perfil: ${error.message}` },
      { status: 400 },
    );
  }

  return NextResponse.json({ ok: true, profile: validation.data });
}
