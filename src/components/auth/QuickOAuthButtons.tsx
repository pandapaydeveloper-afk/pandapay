"use client";

import { useState } from "react";
import { AppleLogo, GoogleLogo } from "@/components/auth/OAuthLogos";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

/**
 * Botones rápidos Liquid Glass con logos oficiales de Google y Apple
 * para acceso o vinculación directa desde la pantalla de inicio.
 */
export function QuickOAuthButtons() {
  const [loadingProvider, setLoadingProvider] = useState<
    "google" | "apple" | null
  >(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function signInWith(provider: "google" | "apple") {
    setErrorMsg(null);
    setLoadingProvider(provider);
    try {
      const supabase = createSupabaseBrowserClient();
      const callbackUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent("/explorar")}`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: callbackUrl },
      });
      if (error) setErrorMsg(error.message);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "No se pudo conectar el acceso.",
      );
    } finally {
      setLoadingProvider(null);
    }
  }

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={loadingProvider !== null}
          onClick={() => signInWith("google")}
          className="glass-pill inline-flex cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/12 disabled:opacity-60"
        >
          <GoogleLogo />
          <span>{loadingProvider === "google" ? "Conectando..." : "Google"}</span>
        </button>

        <button
          type="button"
          disabled={loadingProvider !== null}
          onClick={() => signInWith("apple")}
          className="glass-pill inline-flex cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/12 disabled:opacity-60"
        >
          <AppleLogo />
          <span>{loadingProvider === "apple" ? "Conectando..." : "Apple"}</span>
        </button>
      </div>

      {errorMsg && (
        <p role="alert" className="text-center text-[11px] text-rose-300">
          {errorMsg}
        </p>
      )}
    </div>
  );
}
