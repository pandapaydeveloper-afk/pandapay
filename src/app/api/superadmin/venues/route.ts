import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/modules/audit/service";
import { requireSuperadminApi } from "@/modules/auth/api-guards";
import { isValidVenueCode } from "@/modules/auth/contracts";

function toSlug(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function POST(request: NextRequest) {
  const guard = await requireSuperadminApi();
  if (!guard.ok) return guard.response;

  let body: {
    name?: string;
    venueCode?: string;
    city?: string;
    address?: string;
    description?: string;
    ownerEmail?: string;
    ownerFullName?: string;
    ownerPassword?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const name = (body.name ?? "").trim();
  const venueCode = (body.venueCode ?? "").trim().toUpperCase();
  const slug = toSlug(name);

  if (name.length < 2 || !slug) {
    return NextResponse.json(
      { error: "El nombre del boliche debe tener al menos 2 caracteres." },
      { status: 400 },
    );
  }

  if (!isValidVenueCode(venueCode)) {
    return NextResponse.json(
      {
        error:
          "El código del boliche debe tener entre 4 y 12 caracteres alfanuméricos en mayúscula (ej: NEON01).",
      },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();

  const { data: venue, error: venueErr } = await admin
    .from("venues")
    .insert({
      name,
      slug,
      venue_code: venueCode,
      city: body.city?.trim() || null,
      address: body.address?.trim() || null,
      description: body.description?.trim() || null,
      status: "active",
      created_by: guard.actor.profile.id,
    })
    .select("*")
    .single();

  if (venueErr || !venue) {
    return NextResponse.json(
      { error: venueErr?.message ?? "No se pudo crear el boliche." },
      { status: 400 },
    );
  }

  await recordAuditLog({
    venueId: venue.id,
    actorProfileId: guard.actor.profile.id,
    actorRole: "superadmin",
    action: "venue_created",
    entityType: "venues",
    entityId: venue.id,
    afterData: { name: venue.name, venue_code: venue.venue_code },
  });

  // Opcional: asignar dueño inicial por correo electrónico
  const ownerEmail = body.ownerEmail?.trim().toLowerCase();
  let assignedOwnerEmail: string | null = null;

  if (ownerEmail) {
    const { data: existingProfile } = await admin
      .from("profiles")
      .select("id, email, global_role")
      .ilike("email", ownerEmail)
      .maybeSingle();

    let ownerProfileId = existingProfile?.id as string | undefined;

    if (!ownerProfileId) {
      const ownerPassword = body.ownerPassword ?? "";
      if (ownerPassword.length < 8) {
        return NextResponse.json(
          {
            venue,
            warning:
              "Boliche creado, pero el correo del dueño no existía y faltó una contraseña inicial de al menos 8 caracteres.",
          },
          { status: 201 },
        );
      }

      const { data: newUser, error: userErr } = await admin.auth.admin.createUser({
        email: ownerEmail,
        password: ownerPassword,
        email_confirm: true,
        user_metadata: {
          full_name: body.ownerFullName?.trim() || `Dueño ${venue.name}`,
        },
      });
      if (userErr || !newUser.user) {
        return NextResponse.json(
          {
            venue,
            warning: `Boliche creado, pero falló el alta del dueño: ${userErr?.message}`,
          },
          { status: 201 },
        );
      }
      ownerProfileId = newUser.user.id;
    }

    if (existingProfile?.global_role === "superadmin") {
      return NextResponse.json(
        {
          venue,
          warning:
            "Boliche creado, pero la cuenta Superadmin no puede asignarse como dueño.",
        },
        { status: 201 },
      );
    }

    await admin.from("venue_memberships").insert({
      venue_id: venue.id,
      profile_id: ownerProfileId,
      role: "owner",
      status: "active",
      created_by: guard.actor.profile.id,
    });

    assignedOwnerEmail = ownerEmail;
    await recordAuditLog({
      venueId: venue.id,
      actorProfileId: guard.actor.profile.id,
      actorRole: "superadmin",
      action: "venue_owner_assigned",
      entityType: "venue_memberships",
      entityId: ownerProfileId,
      afterData: { owner_email: ownerEmail },
    });
  }

  return NextResponse.json({ venue, assignedOwnerEmail }, { status: 201 });
}
