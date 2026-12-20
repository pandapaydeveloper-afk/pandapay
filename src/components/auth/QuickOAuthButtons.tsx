"use client";

import { useState } from "react";
import {
  AppleLogo,
  FacebookLogo,
  GoogleLogo,
} from "@/components/auth/OAuthLogos";
import {
  startOAuthSignIn,
  type OAuthProviderId,
} from "@/modules/auth/oauth";

/**
 * Botones rápidos Liquid Glass con logos oficiales de Google, Apple y Facebook
 * para acceso o registro directo desde la pantalla de inicio.
 */
export function QuickOAuthButtons() {
  const [loadingProvider, setLoadingProvider] =
    useState<OAuthProviderId | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function signInWith(provider: OAuthProviderId) {
    setErrorMsg(null);
    setLoadingProvider(provider);
    try {
      const result = await startOAuthSignIn(provider, "/explorar");
      if (!result.ok) {
        setErrorMsg(result.error);
        setLoadingProvider(null);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "No se pudo conectar el acceso.",
      );
      setLoadingProvider(null);
    }
  }

  return (
    <div className="space-y-2.5">
      <p className="text-center text-xs text-zinc-300">
        o también podés registrarte con
      </p>

      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          disabled={loadingProvider !== null}
          onClick={() => signInWith("google")}
          aria-label="Continuar con Google"
          className="glass-pill inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-2.5 py-2.5 text-xs font-semibold text-white transition hover:bg-white/12 disabled:opacity-60"
        >
          <GoogleLogo />
          <span>{loadingProvider === "google" ? "..." : "Google"}</span>
        </button>

        <button
          type="button"
          disabled={loadingProvider !== null}
          onClick={() => signInWith("apple")}
          aria-label="Continuar con Apple"
          className="glass-pill inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-2.5 py-2.5 text-xs font-semibold text-white transition hover:bg-white/12 disabled:opacity-60"
        >
          <AppleLogo />
          <span>{loadingProvider === "apple" ? "..." : "Apple"}</span>
        </button>

        <button
          type="button"
          disabled={loadingProvider !== null}
          onClick={() => signInWith("facebook")}
          aria-label="Continuar con Facebook"
          className="glass-pill inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-2.5 py-2.5 text-xs font-semibold text-white transition hover:bg-white/12 disabled:opacity-60"
        >
          <FacebookLogo />
          <span>{loadingProvider === "facebook" ? "..." : "Facebook"}</span>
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
