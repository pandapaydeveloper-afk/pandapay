import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getPublicEnv, hasSupabasePublicConfig } from "@/lib/env";

/**
 * Crea el cliente Supabase en Server Components y Route Handlers respetando
 * la sesión del usuario autenticado mediante cookies HttpOnly.
 */
export async function createSupabaseServerClient() {
  if (!hasSupabasePublicConfig()) {
    return null;
  }

  const cookieStore = await cookies();
  const { supabaseUrl, supabaseAnonKey } = getPublicEnv();

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(
        cookiesToSet: { name: string; value: string; options: CookieOptions }[],
      ) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Invocado desde un Server Component de solo lectura; el middleware refresca la sesión.
        }
      },
    },
  });
}
