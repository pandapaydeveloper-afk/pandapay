import { createBrowserClient } from "@supabase/ssr";
import { getPublicEnv, hasSupabasePublicConfig } from "@/lib/env";

/**
 * Crea el cliente Supabase para componentes Client usando únicamente la clave pública anon.
 */
export function createSupabaseBrowserClient() {
  if (!hasSupabasePublicConfig()) {
    throw new Error(
      "Supabase no está configurado todavía. Completá .env.local en la Fase 2 de la Etapa 1.",
    );
  }
  const { supabaseUrl, supabaseAnonKey } = getPublicEnv();
  return createBrowserClient(supabaseUrl, supabaseAnonKey);
}
