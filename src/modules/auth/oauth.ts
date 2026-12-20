"use client";

import { getPublicEnv } from "@/lib/env";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export type OAuthProviderId = "google" | "apple" | "facebook";

export const OAUTH_PROVIDER_LABELS: Record<OAuthProviderId, string> = {
  google: "Google",
  apple: "Apple",
  facebook: "Facebook",
};

interface SupabaseAuthSettingsResponse {
  external?: Partial<Record<OAuthProviderId, boolean>>;
}

let cachedExternalProviders: Partial<Record<OAuthProviderId, boolean>> | null =
  null;

async function isOAuthProviderEnabledInSupabase(
  provider: OAuthProviderId,
): Promise<boolean | null> {
  if (cachedExternalProviders && provider in cachedExternalProviders) {
    return cachedExternalProviders[provider] ?? null;
  }

  try {
    const { supabaseUrl, supabaseAnonKey } = getPublicEnv();
    const res = await fetch(`${supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: supabaseAnonKey },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as SupabaseAuthSettingsResponse;
    if (data.external) {
      cachedExternalProviders = data.external;
      return data.external[provider] ?? null;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Inicia el flujo OAuth con Google, Apple o Facebook generando la URL PKCE en Supabase
 * y validando si el proveedor está habilitado antes de redirigir fuera de la app.
 */
export async function startOAuthSignIn(
  provider: OAuthProviderId,
  nextPath = "/explorar",
): Promise<{ ok: true } | { ok: false; error: string }> {
  const safeNext =
    nextPath.startsWith("/") && !nextPath.startsWith("//")
      ? nextPath
      : "/explorar";
  const label = OAUTH_PROVIDER_LABELS[provider];

  const enabled = await isOAuthProviderEnabledInSupabase(provider);
  if (enabled === false) {
    return {
      ok: false,
      error: `El inicio con ${label} todavía no está habilitado en Supabase Auth (Authentication → Providers).`,
    };
  }

  const supabase = createSupabaseBrowserClient();
  const callbackUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: callbackUrl,
      skipBrowserRedirect: true,
    },
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  if (!data?.url) {
    return {
      ok: false,
      error: `No se pudo generar la redirección de acceso con ${label}.`,
    };
  }

  window.location.assign(data.url);
  return { ok: true };
}
