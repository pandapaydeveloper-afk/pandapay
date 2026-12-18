import { NextResponse, type NextRequest } from "next/server";
import { canAssignVenueRole } from "@/lib/permissions/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/modules/audit/service";
import { requireVenueApiPermission } from "@/modules/auth/api-guards";
import { normalizePermissionList } from "@/modules/staff/contracts";
import type { MembershipStatus, VenueRole } from "@/types/domain";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ membershipId: string }> },
) {
  const { membershipId } = await context.params;
  let body: {
    venueId?: string;
    status?: MembershipStatus;
    newPassword?: string;
    permissions?: string[];
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const venueId = (body.venueId ?? "").trim();
  if (!venueId) {
    return NextResponse.json({ error: "Falta venueId." }, { status: 400 });
  }

  const guard = await requireVenueApiPermission(venueId, {
    requiredPermission: "staff.manage",
  });
  if (!guard.ok) return guard.response;

  const admin = createSupabaseAdminClient();
  const { data: target } = await admin
    .from("venue_memberships")
    .select("*")
    .eq("id", membershipId)
    .eq("venue_id", venueId)
    .maybeSingle();

  if (!target) {
    return NextResponse.json(
      { error: "Miembro no encontrado en este boliche." },
      { status: 404 },
    );
  }

  if (
    !canAssignVenueRole(
      guard.isSuperadminOverride ? "superadmin" : guard.membership.role,
      target.role as VenueRole,
    )
  ) {
    return NextResponse.json(
      { error: "No podés modificar a un miembro de igual o mayor jerarquía." },
      { status: 403 },
    );
  }

  // Cambio de estado (active / suspended)
  if (body.status === "active" || body.status === "suspended") {
    const { error } = await admin
      .from("venue_memberships")
      .update({ status: body.status })
      .eq("id", membershipId)
      .eq("venue_id", venueId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await recordAuditLog({
      venueId,
      actorProfileId: guard.actor.profile.id,
      actorRole: guard.membership.role,
      action: "staff_status_updated",
      entityType: "venue_memberships",
      entityId: membershipId,
      beforeData: { status: target.status },
      afterData: { status: body.status },
    });
  }

  // Reseteo de contraseña para staff interno (Barra / Puerta)
  if (body.newPassword !== undefined) {
    if (target.role !== "bar_staff" && target.role !== "door_staff") {
      return NextResponse.json(
        { error: "Solo podés restablecer contraseñas de personal interno." },
        { status: 400 },
      );
    }
    if (body.newPassword.length < 6) {
      return NextResponse.json(
        { error: "La nueva contraseña debe tener al menos 6 caracteres." },
        { status: 400 },
      );
    }

    const { error: pwErr } = await admin.auth.admin.updateUserById(
      target.profile_id as string,
      { password: body.newPassword },
    );
    if (pwErr) {
      return NextResponse.json({ error: pwErr.message }, { status: 400 });
    }

    await recordAuditLog({
      venueId,
      actorProfileId: guard.actor.profile.id,
      actorRole: guard.membership.role,
      action: "internal_staff_password_reset",
      entityType: "venue_memberships",
      entityId: membershipId,
      afterData: { username: target.username },
    });
  }

  // Actualización de checkboxes de permisos de Encargado (exclusivo del Dueño)
  if (body.permissions !== undefined) {
    if (guard.membership.role !== "owner") {
      return NextResponse.json(
        { error: "Solo el dueño puede modificar permisos de encargados." },
        { status: 403 },
      );
    }
    if (target.role !== "manager") {
      return NextResponse.json(
        { error: "Los checkboxes aplican únicamente a encargados." },
        { status: 400 },
      );
    }

    const nextPerms = normalizePermissionList(body.permissions);
    const { data: beforePerms } = await admin
      .from("membership_permissions")
      .select("permission_key")
      .eq("membership_id", membershipId);

    await admin
      .from("membership_permissions")
      .delete()
      .eq("membership_id", membershipId)
      .eq("venue_id", venueId);

    if (nextPerms.length > 0) {
      await admin.from("membership_permissions").insert(
        nextPerms.map((permission_key) => ({
          venue_id: venueId,
          membership_id: membershipId,
          permission_key,
          granted_by: guard.actor.profile.id,
        })),
      );
    }

    await recordAuditLog({
      venueId,
      actorProfileId: guard.actor.profile.id,
      actorRole: "owner",
      action: "manager_permissions_updated",
      entityType: "membership_permissions",
      entityId: membershipId,
      beforeData: {
        permissions: (beforePerms ?? []).map((p) => p.permission_key),
      },
      afterData: { permissions: nextPerms },
    });
  }

  return NextResponse.json({ ok: true });
}
