import type { GlobalRole, StaffOperationalRole } from "@/types/domain";

export type ClientAuthProvider = "google" | "apple" | "phone" | "email";

/**
 * Credenciales internas para personal de puerta y barra.
 * No requiere correo electrónico ni teléfono personal.
 */
export interface InternalStaffLoginInput {
  venueCode: string;
  username: string;
  password: string;
}

/**
 * Construye el identificador interno no ruteable utilizado en Supabase Auth
 * para autenticar credenciales internas de barra/puerta preservando RLS.
 */
export function buildInternalStaffEmail(
  venueId: string,
  username: string,
): string {
  const normalizedUser = username.trim().toLowerCase();
  return `${normalizedUser}.${venueId}@staff.pandapay.internal`;
}

export function isValidVenueCode(code: string): boolean {
  return /^[A-Z0-9]{4,12}$/.test(code.trim().toUpperCase());
}

export function isValidInternalUsername(username: string): boolean {
  return /^[a-z0-9._-]{3,32}$/.test(username.trim().toLowerCase());
}

export function getStaffLandingPath(role: StaffOperationalRole): string {
  return role === "door_staff" ? "/staff/door" : "/staff/bar";
}

export function canPubliclyRegisterRole(role: GlobalRole): boolean {
  return role === "user";
}
