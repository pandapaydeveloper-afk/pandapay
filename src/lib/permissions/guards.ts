import { STAFF_ALLOWED_PASS_TYPE } from "@/lib/permissions/catalog";
import type {
  GlobalRole,
  PermissionKey,
  QrPassType,
  VenueMembership,
  VenueRole,
} from "@/types/domain";

export interface ActorSecurityContext {
  profileId: string;
  globalRole: GlobalRole;
  isActive: boolean;
  memberships: readonly VenueMembership[];
  permissionsByMembershipId: Record<string, readonly PermissionKey[]>;
}

/**
 * Verifica si un actor posee acceso de Superadministrador activo.
 */
export function isSuperadminActor(actor: ActorSecurityContext): boolean {
  return actor.isActive && actor.globalRole === "superadmin";
}

/**
 * Obtiene la membresía activa del actor dentro de un boliche específico.
 */
export function getActiveVenueMembership(
  actor: ActorSecurityContext,
  venueId: string,
): VenueMembership | null {
  if (!actor.isActive) return null;
  return (
    actor.memberships.find(
      (m) => m.venue_id === venueId && m.status === "active",
    ) ?? null
  );
}

/**
 * Evalúa si un actor tiene un permiso específico dentro de un boliche.
 * Garantiza aislamiento estricto por venue_id.
 */
export function hasVenuePermission(
  actor: ActorSecurityContext,
  venueId: string,
  permission: PermissionKey,
): boolean {
  if (isSuperadminActor(actor)) return true;

  const membership = getActiveVenueMembership(actor, venueId);
  if (!membership) return false;

  if (membership.role === "owner") return true;
  if (membership.role !== "manager") return false;

  const granted = actor.permissionsByMembershipId[membership.id] ?? [];
  return granted.includes(permission);
}

/**
 * Regla de servidor: Puerta solo valida entradas; Barra solo valida consumiciones.
 */
export function canRoleValidatePassType(
  role: VenueRole,
  passType: QrPassType,
): boolean {
  if (role !== "door_staff" && role !== "bar_staff") {
    return false;
  }
  return STAFF_ALLOWED_PASS_TYPE[role] === passType;
}

/**
 * Regla anti-escalación para asignación de roles dentro de un boliche.
 */
export function canAssignVenueRole(
  actorRole: VenueRole | "superadmin",
  targetRole: VenueRole,
): boolean {
  if (actorRole === "superadmin") return true;
  if (actorRole === "owner") return targetRole !== "owner";
  if (actorRole === "manager") {
    return targetRole === "bar_staff" || targetRole === "door_staff";
  }
  return false;
}

/**
 * Garantiza que un dueño no pueda modificar comisiones ni auto-aprobar cambios de modalidad.
 */
export function canActorApprovePaymentModeChange(
  actor: ActorSecurityContext,
): boolean {
  return isSuperadminActor(actor);
}
