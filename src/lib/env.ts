/**
 * Validación y acceso centralizado a variables de entorno.
 * Las variables privadas NUNCA se leen desde módulos cliente.
 */

export interface PublicEnv {
  supabaseUrl: string;
  supabaseAnonKey: string;
  appUrl: string;
  appEnv: string;
  whatsappCommercialNumber: string | null;
}

function sanitizeWhatsappNumber(raw: string | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}

/**
 * Obtiene únicamente las variables públicas seguras para navegador y servidor.
 */
export function getPublicEnv(): PublicEnv {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

  return {
    supabaseUrl,
    supabaseAnonKey,
    appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
    appEnv: process.env.NEXT_PUBLIC_APP_ENV ?? "development",
    whatsappCommercialNumber: sanitizeWhatsappNumber(
      process.env.NEXT_PUBLIC_WHATSAPP_COMMERCIAL_NUMBER,
    ),
  };
}

/**
 * Verifica que las variables públicas de Supabase estén configuradas con formato válido.
 */
export function hasSupabasePublicConfig(): boolean {
  const { supabaseUrl, supabaseAnonKey } = getPublicEnv();
  return (
    supabaseUrl.startsWith("https://") &&
    !supabaseUrl.includes("TU-PROYECTO") &&
    supabaseAnonKey.length > 20 &&
    !supabaseAnonKey.includes("reemplazar-con")
  );
}

/**
 * Obtiene la clave privilegiada service_role exclusivamente en el servidor.
 * Lanza error inmediato si se intenta invocar en el navegador o sin configuración.
 */
export function getSupabaseServiceRoleKey(): string {
  if (typeof window !== "undefined") {
    throw new Error(
      "VIOLACIÓN DE SEGURIDAD: SUPABASE_SERVICE_ROLE_KEY no puede accederse desde el navegador.",
    );
  }
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (!key || key.includes("reemplazar-con")) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY no está configurada en el entorno del servidor.",
    );
  }
  return key;
}
