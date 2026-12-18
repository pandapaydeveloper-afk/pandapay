import "server-only";
import { NextResponse } from "next/server";
import {
  getActiveVenueMembership,
  hasVenuePermission,
  isSuperadminActor,
} from "@/lib/permissions/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedActor, type AuthenticatedActor } from "@/modules/auth/server";
import type { PermissionKey, VenueMembership } from "@/types/domain";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Guard estricto de API para rutas exclusivas del Superadministrador.
 */
export async function requireSuperadminApi(): Promise<
  | { ok: true; actor: AuthenticatedActor }
  | { ok: false; response: NextResponse }
> {
  const actor = await getAuthenticatedActor();
  if (!actor || !isSuperadminActor(actor.security)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Acceso denegado. Exclusivo Superadministrador." },
        { status: 403 },
      ),
    };
  }
  return { ok: true, actor };
}

/**
 * Guard estricto multi-tenant para endpoints administrativos de un boliche.
 * Habilita también al Superadministrador a operar directamente cualquier boliche en modo dueño.
 */
export async function requireVenueApiPermission(
  venueId: string,
  options?: { requiredPermission?: PermissionKey; requireOwner?: boolean },
): Promise<
  | {
      ok: true;
      actor: AuthenticatedActor;
      membership: VenueMembership;
      isSuperadminOverride: boolean;
    }
  | { ok: false; response: NextResponse }
> {
  const actor = await getAuthenticatedActor();
  if (!actor) {
    return {
      ok: false,
      response: NextResponse.json({ error: "No autenticado." }, { status: 401 }),
    };
  }

  if (isSuperadminActor(actor.security)) {
    if (!UUID_REGEX.test(venueId)) {
      return {
        ok: false,
        response: NextResponse.json({ error: "Boliche inválido." }, { status: 400 }),
      };
    }

    const admin = createSupabaseAdminClient();
    const { data: venue } = await admin
      .from("venues")
      .select("id, created_at, updated_at")
      .eq("id", venueId)
      .maybeSingle();

    if (!venue) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Boliche no encontrado." },
          { status: 404 },
        ),
      };
    }

    return {
      ok: true,
      actor,
      membership: {
        id: `superadmin:${actor.profile.id}:${venueId}`,
        venue_id: venueId,
        profile_id: actor.profile.id,
        role: "owner",
        username: null,
        status: "active",
        created_by: null,
        created_at: venue.created_at as string,
        updated_at: venue.updated_at as string,
      },
      isSuperadminOverride: true,
    };
  }

  const membership = getActiveVenueMembership(actor.security, venueId);
  if (
    !membership ||
    (membership.role !== "owner" && membership.role !== "manager")
  ) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "No pertenecés a la administración de este boliche." },
        { status: 403 },
      ),
    };
  }

  if (options?.requireOwner && membership.role !== "owner") {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Operación exclusiva del dueño del boliche." },
        { status: 403 },
      ),
    };
  }

  if (
    options?.requiredPermission &&
    !hasVenuePermission(actor.security, venueId, options.requiredPermission)
  ) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `Permiso requerido (${options.requiredPermission}) no otorgado.`,
        },
        { status: 403 },
      ),
    };
  }

  return { ok: true, actor, membership, isSuperadminOverride: false };
}
