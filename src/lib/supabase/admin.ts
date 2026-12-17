import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getPublicEnv, getSupabaseServiceRoleKey } from "@/lib/env";

/**
 * Cliente administrativo privilegiado (service_role) exclusivamente de servidor.
 * Protegido en compilación por `server-only` y en runtime por `getSupabaseServiceRoleKey`.
 */
export function createSupabaseAdminClient() {
  const { supabaseUrl } = getPublicEnv();
  const serviceRoleKey = getSupabaseServiceRoleKey();

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
