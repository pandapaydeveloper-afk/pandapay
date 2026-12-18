import "server-only";
import { redirect } from "next/navigation";
import {
  getActiveVenueMembership,
  hasVenuePermission,
  isSuperadminActor,
  type ActorSecurityContext,
} from "@/lib/permissions/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  PermissionKey,
  Profile,
  Venue,
  VenueMembership,
  VenueRole,
} from "@/types/domain";

export interface AuthenticatedActor {
  profile: Profile;
  security: ActorSecurityContext;
  venuesById: Record<string, Venue>;
}

/**
 * Resuelve el usuario autenticado actual, su perfil, sus membresías activas
 * y los permisos granulares otorgados por cada boliche.
 */
export async function getAuthenticatedActor(): Promise<AuthenticatedActor | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return null;

  const admin = createSupabaseAdminClient();

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single<Profile>();

  if (profileError || !profile || !profile.is_active) {
    return null;
  }

  const { data: membershipsData } = await admin
    .from("venue_memberships")
    .select("*")
    .eq("profile_id", profile.id)
    .eq("status", "active");

  const memberships = (membershipsData ?? []) as VenueMembership[];
  const membershipIds = memberships.map((m) => m.id);
  const venueIds = Array.from(new Set(memberships.map((m) => m.venue_id)));

  const permissionsByMembershipId: Record<string, PermissionKey[]> = {};
  if (membershipIds.length > 0) {
    const { data: permsData } = await admin
      .from("membership_permissions")
      .select("membership_id, permission_key")
      .in("membership_id", membershipIds);

    for (const row of permsData ?? []) {
      const mId = row.membership_id as string;
      const key = row.permission_key as PermissionKey;
      permissionsByMembershipId[mId] ??= [];
      permissionsByMembershipId[mId].push(key);
    }
  }

  const venuesById: Record<string, Venue> = {};
  if (venueIds.length > 0) {
    const { data: venuesData } = await admin
      .from("venues")
      .select("*")
      .in("id", venueIds);

    for (const v of (venuesData ?? []) as Venue[]) {
      venuesById[v.id] = v;
    }
  }

  // Filtra membresías de boliches suspendidos para roles operativos/admin del boliche
  const activeVenueMemberships = memberships.filter(
    (m) => venuesById[m.venue_id]?.status === "active",
  );

  return {
    profile,
    venuesById,
    security: {
      profileId: profile.id,
      globalRole: profile.global_role,
      isActive: profile.is_active,
      memberships: activeVenueMemberships,
      permissionsByMembershipId,
    },
  };
}

/**
 * Exige una sesión autenticada válida (para flujo cliente/general).
 */
export async function requireAuthenticatedActor(
  redirectTo = "/login",
): Promise<AuthenticatedActor> {
  const actor = await getAuthenticatedActor();
  if (!actor) redirect(redirectTo);
  return actor;
}

/**
 * Exige cuenta única de Superadministrador activa.
 */
export async function requireSuperadminActor(): Promise<AuthenticatedActor> {
  const actor = await getAuthenticatedActor();
  if (!actor || !isSuperadminActor(actor.security)) {
    redirect("/superadmin/login");
  }
  return actor;
}

/**
 * Exige membresía operativa de staff (Puerta o Barra) activa sobre algún boliche.
 */
export async function requireStaffActor(expectedRole?: "door_staff" | "bar_staff"): Promise<{
  actor: AuthenticatedActor;
  membership: VenueMembership;
  venue: Venue;
}> {
  const actor = await getAuthenticatedActor();
  if (!actor) redirect("/staff/login");

  const staffMembership = actor.security.memberships.find((m) =>
    expectedRole
      ? m.role === expectedRole
      : m.role === "door_staff" || m.role === "bar_staff",
  );

  if (!staffMembership) {
    const otherStaff = actor.security.memberships.find(
      (m) => m.role === "door_staff" || m.role === "bar_staff",
    );
    if (otherStaff?.role === "door_staff") redirect("/staff/door");
    if (otherStaff?.role === "bar_staff") redirect("/staff/bar");
    redirect("/staff/login");
  }

  const venue = actor.venuesById[staffMembership.venue_id];
  if (!venue || venue.status !== "active") {
    redirect("/staff/login");
  }

  return { actor, membership: staffMembership, venue };
}

/**
 * Resuelve el contexto administrativo (Dueño o Encargado) para un boliche.
 * Si no se pasa venueId, selecciona el primer boliche donde sea owner o manager.
 */
export async function requireVenueAdminContext(options?: {
  venueId?: string;
  requiredPermission?: PermissionKey;
  requireOwner?: boolean;
}): Promise<{
  actor: AuthenticatedActor;
  membership: VenueMembership;
  venue: Venue;
  grantedPermissions: PermissionKey[];
}> {
  const actor = await getAuthenticatedActor();
  if (!actor) redirect("/login?next=/admin");

  const adminMemberships = actor.security.memberships.filter(
    (m) => m.role === "owner" || m.role === "manager",
  );

  const selected = options?.venueId
    ? getActiveVenueMembership(actor.security, options.venueId)
    : adminMemberships[0] ?? null;

  if (!selected || (selected.role !== "owner" && selected.role !== "manager")) {
    redirect("/");
  }

  if (options?.requireOwner && selected.role !== "owner") {
    redirect("/admin");
  }

  if (
    options?.requiredPermission &&
    !hasVenuePermission(
      actor.security,
      selected.venue_id,
      options.requiredPermission,
    )
  ) {
    redirect("/admin");
  }

  const venue = actor.venuesById[selected.venue_id];
  if (!venue) redirect("/");

  const grantedPermissions =
    selected.role === "owner"
      ? ([
          "sales.view",
          "prices.edit",
          "products.manage",
          "presales.manage",
          "tickets.manage",
          "staff.manage",
          "reports.view",
          "audits.view",
        ] as PermissionKey[])
      : [...(actor.security.permissionsByMembershipId[selected.id] ?? [])];

  return { actor, membership: selected, venue, grantedPermissions };
}

export function isAdminRole(role: VenueRole): boolean {
  return role === "owner" || role === "manager";
}
