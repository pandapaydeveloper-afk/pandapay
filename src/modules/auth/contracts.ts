import type { GlobalRole, Profile, StaffOperationalRole } from "@/types/domain";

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

export interface ClientIdentityInput {
  fullName: string;
  age: number | string;
  dni: string;
}

export interface ValidatedClientIdentity {
  fullName: string;
  age: number;
  dni: string;
}

export function normalizeDni(raw: string): string {
  return raw.replace(/\D/g, "");
}

export function validateClientIdentityProfile(
  input: ClientIdentityInput,
):
  | { ok: true; data: ValidatedClientIdentity }
  | { ok: false; error: string } {
  const fullName = input.fullName.trim().replace(/\s+/g, " ");
  if (fullName.length < 3) {
    return {
      ok: false,
      error: "Ingresá tu nombre completo (mínimo 3 caracteres).",
    };
  }

  const parsedAge =
    typeof input.age === "number"
      ? input.age
      : Number.parseInt(String(input.age).trim(), 10);

  if (!Number.isInteger(parsedAge) || parsedAge < 18 || parsedAge > 110) {
    return {
      ok: false,
      error: "Debés ser mayor de 18 años para registrarte en PandaPay.",
    };
  }

  const dni = normalizeDni(input.dni);
  if (!/^[0-9]{7,9}$/.test(dni)) {
    return {
      ok: false,
      error: "Ingresá un DNI válido de 7 a 9 dígitos (sin puntos ni espacios).",
    };
  }

  return {
    ok: true,
    data: { fullName, age: parsedAge, dni },
  };
}

export function isClientProfileComplete(
  profile: Pick<
    Profile,
    "full_name" | "age" | "dni" | "is_internal_staff" | "global_role"
  >,
): boolean {
  if (profile.global_role === "superadmin" || profile.is_internal_staff) {
    return true;
  }
  const hasName = (profile.full_name ?? "").trim().length >= 3;
  const hasAge =
    typeof profile.age === "number" && profile.age >= 18 && profile.age <= 110;
  const hasDni =
    typeof profile.dni === "string" && /^[0-9]{7,9}$/.test(profile.dni);
  return hasName && hasAge && hasDni;
}
