import { NextResponse, type NextRequest } from "next/server";
import { canAssignVenueRole } from "@/lib/permissions/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/modules/audit/service";
import { requireVenueApiPermission } from "@/modules/auth/api-guards";
import {
  buildInternalStaffEmail,
  isValidInternalUsername,
} from "@/modules/auth/contracts";
import { normalizePermissionList } from "@/modules/staff/contracts";
import type { VenueRole } from "@/types/domain";

export async function POST(request: NextRequest) {
  let body: {
    venueId?: string;
    role?: VenueRole;
    fullName?: string;
    username?: string;
    email?: string;
    password?: string;
    permissions?: string[];
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const venueId = (body.venueId ?? "").trim();
  const targetRole = body.role;
  const fullName = (body.fullName ?? "").trim();
  const password = body.password ?? "";

  if (!venueId || !targetRole || fullName.length < 2) {
    return NextResponse.json(
      { error: "Faltan datos obligatorios del empleado." },
      { status: 400 },
    );
  }

  const guard = await requireVenueApiPermission(venueId, {
    requiredPermission: "staff.manage",
  });
  if (!guard.ok) return guard.response;

  if (
    !canAssignVenueRole(
      guard.isSuperadminOverride ? "superadmin" : guard.membership.role,
      targetRole,
    )
  ) {
    return NextResponse.json(
      { error: "No tenés jerarquía suficiente para crear ese rol." },
      { status: 403 },
    );
  }

  const admin = createSupabaseAdminClient();

  // Alta de personal operativo de Barra / Puerta (usuario interno sin email ni teléfono)
  if (targetRole === "bar_staff" || targetRole === "door_staff") {
    const username = (body.username ?? "").trim().toLowerCase();
    if (!isValidInternalUsername(username)) {
      return NextResponse.json(
        {
          error:
            "El usuario interno debe tener 3 a 32 caracteres (a-z, 0-9, ., _, -).",
        },
        { status: 400 },
      );
    }
    if (password.length < 6) {
      return NextResponse.json(
        { error: "La contraseña del empleado debe tener al menos 6 caracteres." },
        { status: 400 },
      );
    }

    const { data: existingUsername } = await admin
      .from("venue_memberships")
      .select("id")
      .eq("venue_id", venueId)
      .ilike("username", username)
      .maybeSingle();

    if (existingUsername) {
      return NextResponse.json(
        { error: "Ese usuario ya existe en este boliche." },
        { status: 409 },
      );
    }

    const internalEmail = buildInternalStaffEmail(venueId, username);
    const { data: createdAuth, error: authErr } =
      await admin.auth.admin.createUser({
        email: internalEmail,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          is_internal_staff: true,
        },
      });

    if (authErr || !createdAuth.user) {
      return NextResponse.json(
        { error: authErr?.message ?? "No se pudo crear la cuenta interna." },
        { status: 400 },
      );
    }

    const { data: membership, error: memErr } = await admin
      .from("venue_memberships")
      .insert({
        venue_id: venueId,
        profile_id: createdAuth.user.id,
        role: targetRole,
        username,
        status: "active",
        created_by: guard.actor.profile.id,
      })
      .select("*")
      .single();

    if (memErr || !membership) {
      await admin.auth.admin.deleteUser(createdAuth.user.id);
      return NextResponse.json(
        { error: memErr?.message ?? "No se pudo registrar la membresía." },
        { status: 400 },
      );
    }

    await recordAuditLog({
      venueId,
      actorProfileId: guard.actor.profile.id,
      actorRole: guard.membership.role,
      action: "internal_staff_created",
      entityType: "venue_memberships",
      entityId: membership.id,
      afterData: { role: targetRole, username, full_name: fullName },
    });

    return NextResponse.json({ membership }, { status: 201 });
  }

  // Alta de Encargado (exclusivo del Dueño)
  const email = (body.email ?? "").trim().toLowerCase();
  if (!email || !email.includes("@")) {
    return NextResponse.json(
      { error: "Ingresá un correo electrónico válido para el encargado." },
      { status: 400 },
    );
  }

  const { data: existingProfile } = await admin
    .from("profiles")
    .select("id, global_role")
    .ilike("email", email)
    .maybeSingle();

  if (existingProfile?.global_role === "superadmin") {
    return NextResponse.json(
      { error: "No se puede vincular la cuenta de Superadministrador." },
      { status: 400 },
    );
  }

  let profileId = existingProfile?.id as string | undefined;
  if (!profileId) {
    if (password.length < 8) {
      return NextResponse.json(
        {
          error:
            "El usuario no existe aún; ingresá una contraseña inicial de al menos 8 caracteres.",
        },
        { status: 400 },
      );
    }
    const { data: createdManager, error: mgrAuthErr } =
      await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });
    if (mgrAuthErr || !createdManager.user) {
      return NextResponse.json(
        { error: mgrAuthErr?.message ?? "No se pudo crear el encargado." },
        { status: 400 },
      );
    }
    profileId = createdManager.user.id;
  }

  const { data: membership, error: memErr } = await admin
    .from("venue_memberships")
    .insert({
      venue_id: venueId,
      profile_id: profileId,
      role: "manager",
      status: "active",
      created_by: guard.actor.profile.id,
    })
    .select("*")
    .single();

  if (memErr || !membership) {
    return NextResponse.json(
      { error: memErr?.message ?? "El usuario ya pertenece a este boliche." },
      { status: 400 },
    );
  }

  const permissions = normalizePermissionList(body.permissions ?? []);
  if (permissions.length > 0) {
    await admin.from("membership_permissions").insert(
      permissions.map((permission_key) => ({
        venue_id: venueId,
        membership_id: membership.id,
        permission_key,
        granted_by: guard.actor.profile.id,
      })),
    );
  }

  await recordAuditLog({
    venueId,
    actorProfileId: guard.actor.profile.id,
    actorRole: guard.membership.role,
    action: "manager_created",
    entityType: "venue_memberships",
    entityId: membership.id,
    afterData: { email, permissions },
  });

  return NextResponse.json({ membership, permissions }, { status: 201 });
}
