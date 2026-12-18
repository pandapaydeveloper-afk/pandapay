"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function SuperadminLoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) {
        setErrorMsg("Credenciales inválidas.");
        return;
      }

      const verifyRes = await fetch("/api/superadmin/verify-session", {
        method: "POST",
      });
      if (!verifyRes.ok) {
        const body = (await verifyRes.json()) as { error?: string };
        setErrorMsg(body.error ?? "Acceso denegado.");
        return;
      }

      // Si la cuenta tiene TOTP MFA enrolado, exigir verificación 2FA
      const { data: factorsData } = await supabase.auth.mfa.listFactors();
      const verifiedTotp = factorsData?.totp?.find(
        (f) => f.status === "verified",
      );
      if (verifiedTotp) {
        setMfaFactorId(verifiedTotp.id);
        return;
      }

      router.push("/superadmin");
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error de acceso.");
    } finally {
      setLoading(false);
    }
  }

  async function handleMfaVerify(e: React.FormEvent) {
    e.preventDefault();
    if (!mfaFactorId) return;
    setErrorMsg(null);
    setLoading(true);

    try {
      const supabase = createSupabaseBrowserClient();
      const { data: challenge, error: chalErr } =
        await supabase.auth.mfa.challenge({ factorId: mfaFactorId });
      if (chalErr || !challenge) {
        setErrorMsg(chalErr?.message ?? "No se pudo iniciar desafío MFA.");
        return;
      }

      const { error: verErr } = await supabase.auth.mfa.verify({
        factorId: mfaFactorId,
        challengeId: challenge.id,
        code: totpCode.trim(),
      });
      if (verErr) {
        setErrorMsg("Código 2FA inválido.");
        return;
      }

      router.push("/superadmin");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <GlassCard accent="orange" className="mx-auto max-w-md space-y-4">
      <div className="space-y-1.5">
        <StatusBadge label="Acceso Privado • Sin registro público" tone="orange" />
        <h1 className="text-xl font-bold text-white">
          Ingreso Superadministrador
        </h1>
        <p className="text-xs text-zinc-300">
          Consola única de PandaPay. El acceso público está deshabilitado.
        </p>
      </div>

      {!mfaFactorId ? (
        <form onSubmit={handleLogin} className="space-y-3">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-zinc-300">
              Correo de Superadministrador
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="superadmin@pandapay"
              className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#FF6B2B] focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-zinc-300">
              Contraseña
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#FF6B2B] focus:outline-none"
            />
          </div>

          {errorMsg && (
            <p
              role="alert"
              className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2 text-xs text-rose-200"
            >
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-pandapay-primary w-full cursor-pointer rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-60"
          >
            {loading ? "Validando identidad..." : "Ingresar a consola global"}
          </button>
        </form>
      ) : (
        <form onSubmit={handleMfaVerify} className="space-y-3">
          <p className="text-xs text-zinc-300">
            Ingresá el código de 6 dígitos de tu app autenticadora (2FA).
          </p>
          <input
            type="text"
            required
            value={totpCode}
            onChange={(e) => setTotpCode(e.target.value)}
            placeholder="000000"
            className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-center font-mono text-lg tracking-widest text-white focus:border-[#FF6B2B] focus:outline-none"
          />
          {errorMsg && (
            <p role="alert" className="text-xs text-rose-300">
              {errorMsg}
            </p>
          )}
          <button
            type="submit"
            disabled={loading}
            className="btn-pandapay-primary w-full cursor-pointer rounded-xl px-4 py-2.5 text-sm font-semibold text-white"
          >
            {loading ? "Verificando 2FA..." : "Confirmar código 2FA"}
          </button>
        </form>
      )}
    </GlassCard>
  );
}
