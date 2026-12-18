"use client";

import { useEffect, useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function MfaSetupCard() {
  const [hasVerifiedTotp, setHasVerifiedTotp] = useState<boolean | null>(null);
  const [enrollData, setEnrollData] = useState<{
    factorId: string;
    qrSvgDataUrl: string;
    secret: string;
  } | null>(null);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const supabase = createSupabaseBrowserClient();
        const { data } = await supabase.auth.mfa.listFactors();
        const active = data?.totp?.some((f) => f.status === "verified") ?? false;
        setHasVerifiedTotp(active);
      } catch {
        setHasVerifiedTotp(false);
      }
    }
    load();
  }, []);

  async function startEnroll() {
    setMsg(null);
    const supabase = createSupabaseBrowserClient();
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "PandaPay Superadmin TOTP",
    });
    if (error || !data) {
      setMsg(error?.message ?? "No se pudo iniciar enrolamiento MFA.");
      return;
    }
    setEnrollData({
      factorId: data.id,
      qrSvgDataUrl: data.totp.qr_code,
      secret: data.totp.secret,
    });
  }

  async function verifyEnroll(e: React.FormEvent) {
    e.preventDefault();
    if (!enrollData) return;
    setMsg(null);
    const supabase = createSupabaseBrowserClient();
    const { data: challenge, error: cErr } = await supabase.auth.mfa.challenge({
      factorId: enrollData.factorId,
    });
    if (cErr || !challenge) {
      setMsg(cErr?.message ?? "Error generando desafío.");
      return;
    }
    const { error: vErr } = await supabase.auth.mfa.verify({
      factorId: enrollData.factorId,
      challengeId: challenge.id,
      code: code.trim(),
    });
    if (vErr) {
      setMsg("Código incorrecto.");
      return;
    }
    setEnrollData(null);
    setHasVerifiedTotp(true);
    setMsg("Autenticación 2FA activada correctamente.");
  }

  return (
    <GlassCard accent={hasVerifiedTotp ? "emerald" : "orange"} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-white">
            Seguridad MFA (2FA) del Superadmin
          </h2>
          <p className="text-xs text-zinc-300">
            Recomendado y exigible para proteger la cuenta global única.
          </p>
        </div>
        <StatusBadge
          label={
            hasVerifiedTotp === null
              ? "Verificando..."
              : hasVerifiedTotp
                ? "2FA Activo"
                : "2FA Pendiente"
          }
          tone={hasVerifiedTotp ? "success" : "warning"}
        />
      </div>

      {!hasVerifiedTotp && !enrollData && (
        <button
          type="button"
          onClick={startEnroll}
          className="glass-pill cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/10"
        >
          Activar autenticador TOTP (Google Authenticator / Authy)
        </button>
      )}

      {enrollData && (
        <form onSubmit={verifyEnroll} className="space-y-3">
          <div className="flex flex-wrap items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={enrollData.qrSvgDataUrl}
              alt="QR para app autenticadora"
              className="h-32 w-32 rounded-xl bg-white p-2"
            />
            <div className="space-y-1 text-xs text-zinc-300">
              <p>Escaneá el QR o cargá esta clave secreta:</p>
              <p className="font-mono text-white">{enrollData.secret}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Código de 6 dígitos"
              className="w-44 rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-sm text-white"
            />
            <button
              type="submit"
              className="btn-pandapay-primary cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold text-white"
            >
              Verificar y activar
            </button>
          </div>
        </form>
      )}

      {msg && <p className="text-xs text-emerald-300">{msg}</p>}
    </GlassCard>
  );
}
