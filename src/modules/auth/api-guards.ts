import "server-only";
import { NextResponse } from "next/server";
import {
  getActiveVenueMembership,
  hasVenuePermission,
  isSuperadminActor,
} from "@/lib/permissions/guards";
import { getAuthenticatedActor, type AuthenticatedActor } from "@/modules/auth/server";
import type { PermissionKey, VenueMembership } from "@/types/domain";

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
 */
export async function requireVenueApiPermission(
  venueId: string,
  options?: { requiredPermission?: PermissionKey; requireOwner?: boolean },
): Promise<
  | { ok: true; actor: AuthenticatedActor; membership: VenueMembership }
  | { ok: false; response: NextResponse }
> {
  const actor = await getAuthenticatedActor();
  if (!actor) {
    return {
      ok: false,
      response: NextResponse.json({ error: "No autenticado." }, { status: 401 }),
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

  return { ok: true, actor, membership };
}
