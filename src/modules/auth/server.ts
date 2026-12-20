import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import {
  getActiveVenueMembership,
  hasVenuePermission,
  isSuperadminActor,
  type ActorSecurityContext,
} from "@/lib/permissions/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isClientProfileComplete } from "@/modules/auth/contracts";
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
 * y los permisos granulares otorgados por cada boliche (cacheado por request).
 */
export const getAuthenticatedActor = cache(
  async (): Promise<AuthenticatedActor | null> => {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return null;

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) return null;

    const admin = createSupabaseAdminClient();

    const [
      { data: profile, error: profileError },
      { data: membershipsData },
    ] = await Promise.all([
      admin.from("profiles").select("*").eq("id", user.id).single<Profile>(),
      admin
        .from("venue_memberships")
        .select("*")
        .eq("profile_id", user.id)
        .eq("status", "active"),
    ]);

    if (profileError || !profile || !profile.is_active) {
      return null;
    }

    const memberships = (membershipsData ?? []) as VenueMembership[];
    const membershipIds = memberships.map((m) => m.id);
    const venueIds = Array.from(new Set(memberships.map((m) => m.venue_id)));

    const permissionsByMembershipId: Record<string, PermissionKey[]> = {};
    const venuesById: Record<string, Venue> = {};

    const [{ data: permsData }, { data: venuesData }] = await Promise.all([
      membershipIds.length > 0
        ? admin
            .from("membership_permissions")
            .select("membership_id, permission_key")
            .in("membership_id", membershipIds)
        : Promise.resolve({ data: [] as Array<Record<string, unknown>> }),
      venueIds.length > 0
        ? admin.from("venues").select("*").in("id", venueIds)
        : Promise.resolve({ data: [] as Venue[] }),
    ]);

    for (const row of permsData ?? []) {
      const mId = row.membership_id as string;
      const key = row.permission_key as PermissionKey;
      permissionsByMembershipId[mId] ??= [];
      permissionsByMembershipId[mId].push(key);
    }

    for (const v of (venuesData ?? []) as Venue[]) {
      venuesById[v.id] = v;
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
  },
);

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

export const SUPERADMIN_ADMIN_VENUE_COOKIE = "pandapay_superadmin_venue_id";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ALL_VENUE_PERMISSIONS: PermissionKey[] = [
  "sales.view",
  "prices.edit",
  "products.manage",
  "presales.manage",
  "tickets.manage",
  "staff.manage",
  "reports.view",
  "audits.view",
];

/**
 * Resuelve el contexto administrativo (Dueño, Encargado o Superadmin en modo dueño)
 * para un boliche.
 */
export async function requireVenueAdminContext(options?: {
  venueId?: string;
  requiredPermission?: PermissionKey;
  requiredAnyPermission?: PermissionKey[];
  requireOwner?: boolean;
}): Promise<{
  actor: AuthenticatedActor;
  membership: VenueMembership;
  venue: Venue;
  grantedPermissions: PermissionKey[];
  isSuperadminOverride: boolean;
}> {
  const actor = await getAuthenticatedActor();
  if (!actor) redirect("/login?next=/admin");

  if (isSuperadminActor(actor.security)) {
    const cookieStore = await cookies();
    const requestedVenueId =
      options?.venueId ??
      cookieStore.get(SUPERADMIN_ADMIN_VENUE_COOKIE)?.value ??
      "";
    const admin = createSupabaseAdminClient();

    let venue: Venue | null = null;
    if (UUID_REGEX.test(requestedVenueId)) {
      const { data } = await admin
        .from("venues")
        .select("*")
        .eq("id", requestedVenueId)
        .maybeSingle<Venue>();
      venue = data ?? null;
    }

    if (!venue) {
      const { data } = await admin
        .from("venues")
        .select("*")
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle<Venue>();
      venue = data ?? null;
    }

    if (!venue) {
      redirect("/superadmin");
    }

    const virtualMembership: VenueMembership = {
      id: `superadmin:${actor.profile.id}:${venue.id}`,
      venue_id: venue.id,
      profile_id: actor.profile.id,
      role: "owner",
      username: null,
      status: "active",
      created_by: null,
      created_at: venue.created_at,
      updated_at: venue.updated_at,
    };

    return {
      actor,
      membership: virtualMembership,
      venue,
      grantedPermissions: [...ALL_VENUE_PERMISSIONS],
      isSuperadminOverride: true,
    };
  }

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

  if (
    options?.requiredAnyPermission &&
    options.requiredAnyPermission.length > 0 &&
    !options.requiredAnyPermission.some((perm) =>
      hasVenuePermission(actor.security, selected.venue_id, perm),
    )
  ) {
    redirect("/admin");
  }

  const venue = actor.venuesById[selected.venue_id];
  if (!venue) redirect("/");

  const grantedPermissions =
    selected.role === "owner"
      ? ([...ALL_VENUE_PERMISSIONS] as PermissionKey[])
      : [...(actor.security.permissionsByMembershipId[selected.id] ?? [])];

  return {
    actor,
    membership: selected,
    venue,
    grantedPermissions,
    isSuperadminOverride: false,
  };
}

export function isAdminRole(role: VenueRole): boolean {
  return role === "owner" || role === "manager";
}

/**
 * Si el usuario ya inició sesión, lo redirige directamente a su pantalla principal
 * al abrir la aplicación en "/" sin obligarlo a tocar "Ya sos usuario".
 */
export async function redirectIfAuthenticatedFromLanding(): Promise<void> {
  const actor = await getAuthenticatedActor();
  if (!actor) return;

  if (isSuperadminActor(actor.security)) {
    redirect("/superadmin");
  }

  const staff = actor.security.memberships.find(
    (m) => m.role === "door_staff" || m.role === "bar_staff",
  );
  if (staff?.role === "door_staff") redirect("/staff/door");
  if (staff?.role === "bar_staff") redirect("/staff/bar");

  const adminMembership = actor.security.memberships.find(
    (m) => m.role === "owner" || m.role === "manager",
  );
  if (adminMembership) redirect("/admin");

  if (!isClientProfileComplete(actor.profile)) {
    redirect("/completar-perfil");
  }

  redirect("/explorar");
}
