"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type AuthMethodTab = "email" | "phone";
type EmailMode = "password" | "signup" | "magic";

export function ClientLoginForm({ nextPath }: { nextPath: string }) {
  const router = useRouter();
  const [tab, setTab] = useState<AuthMethodTab>("email");
  const [emailMode, setEmailMode] = useState<EmailMode>("password");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [phone, setPhone] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  function safeNext(): string {
    if (!nextPath.startsWith("/") || nextPath.startsWith("//")) {
      return "/explorar";
    }
    return nextPath;
  }

  async function handleOAuth(provider: "google" | "apple") {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const callbackUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext())}`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: callbackUrl },
      });
      if (error) setErrorMsg(error.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error de autenticación.");
    } finally {
      setLoading(false);
    }
  }

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);

    try {
      const supabase = createSupabaseBrowserClient();
      const cleanEmail = email.trim().toLowerCase();

      if (emailMode === "magic") {
        const callbackUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext())}`;
        const { error } = await supabase.auth.signInWithOtp({
          email: cleanEmail,
          options: { emailRedirectTo: callbackUrl },
        });
        if (error) {
          setErrorMsg(error.message);
        } else {
          setInfoMsg("Te enviamos un enlace mágico de acceso a tu correo.");
        }
        return;
      }

      if (emailMode === "signup") {
        const callbackUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext())}`;
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: callbackUrl,
            data: { full_name: fullName.trim() || undefined },
          },
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        if (data.session) {
          router.push(safeNext());
          router.refresh();
        } else {
          setInfoMsg("Cuenta creada. Revisá tu correo para confirmar el acceso.");
        }
        return;
      }

      const { error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (error) {
        setErrorMsg("Correo o contraseña incorrectos.");
        return;
      }

      router.push(safeNext());
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error al iniciar sesión.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSendPhoneOtp(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithOtp({
        phone: phone.trim(),
      });
      if (error) {
        setErrorMsg(error.message);
      } else {
        setOtpSent(true);
        setInfoMsg("Código SMS enviado. Ingresalo abajo para verificar.");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error al enviar SMS.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyPhoneOtp(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.verifyOtp({
        phone: phone.trim(),
        token: otpCode.trim(),
        type: "sms",
      });
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      router.push(safeNext());
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Código SMS inválido.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <GlassCard accent="violet" className="space-y-5">
        <div className="space-y-1.5">
          <StatusBadge label="Acceso Clientes y Administradores" tone="violet" />
          <h1 className="text-2xl font-bold text-white">Ingresá a PandaPay</h1>
          <p className="text-xs text-zinc-300">
            Elegí cómo acceder. El registro público crea únicamente cuentas de
            cliente.
          </p>
        </div>

        {/* OAuth Google y Apple */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={loading}
            onClick={() => handleOAuth("google")}
            className="glass-pill cursor-pointer rounded-xl px-3.5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10 disabled:opacity-60"
          >
            Continuar con Google
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => handleOAuth("apple")}
            className="glass-pill cursor-pointer rounded-xl px-3.5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10 disabled:opacity-60"
          >
            Continuar con Apple
          </button>
        </div>

        {/* Selector Correo vs Teléfono */}
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-black/30 p-1">
          <button
            type="button"
            onClick={() => {
              setTab("email");
              setErrorMsg(null);
            }}
            className={`cursor-pointer rounded-lg py-2 text-xs font-semibold transition ${
              tab === "email"
                ? "bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] text-white"
                : "text-zinc-300 hover:text-white"
            }`}
          >
            Correo electrónico
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("phone");
              setErrorMsg(null);
            }}
            className={`cursor-pointer rounded-lg py-2 text-xs font-semibold transition ${
              tab === "phone"
                ? "bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] text-white"
                : "text-zinc-300 hover:text-white"
            }`}
          >
            Número de teléfono
          </button>
        </div>

        {tab === "email" ? (
          <form onSubmit={handleEmailSubmit} className="space-y-3">
            <div className="flex flex-wrap gap-2 text-xs">
              {(
                [
                  ["password", "Con contraseña"],
                  ["signup", "Crear cuenta"],
                  ["magic", "Enlace mágico"],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setEmailMode(mode)}
                  className={`cursor-pointer rounded-full border px-3 py-1 transition ${
                    emailMode === mode
                      ? "border-[#FF6B2B]/60 bg-[#FF6B2B]/20 text-[#FF8A3D]"
                      : "border-white/10 text-zinc-400 hover:text-white"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {emailMode === "signup" && (
              <div className="space-y-1">
                <label className="block text-xs font-medium text-zinc-300">
                  Nombre completo
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Tu nombre"
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#A855F7] focus:outline-none"
                />
              </div>
            )}

            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-300">
                Correo electrónico
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="vos@ejemplo.com"
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#A855F7] focus:outline-none"
              />
            </div>

            {emailMode !== "magic" && (
              <div className="space-y-1">
                <label className="block text-xs font-medium text-zinc-300">
                  Contraseña
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#A855F7] focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-pandapay-primary w-full cursor-pointer rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-60"
            >
              {loading
                ? "Procesando..."
                : emailMode === "signup"
                  ? "Registrarme como cliente"
                  : emailMode === "magic"
                    ? "Enviar enlace al correo"
                    : "Iniciar sesión"}
            </button>
          </form>
        ) : (
          <form
            onSubmit={otpSent ? handleVerifyPhoneOtp : handleSendPhoneOtp}
            className="space-y-3"
          >
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-300">
                Teléfono (formato internacional)
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+5491112345678"
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#A855F7] focus:outline-none"
              />
            </div>

            {otpSent && (
              <div className="space-y-1">
                <label className="block text-xs font-medium text-zinc-300">
                  Código SMS recibido
                </label>
                <input
                  type="text"
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="123456"
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-zinc-500 focus:border-[#A855F7] focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-pandapay-primary w-full cursor-pointer rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-60"
            >
              {loading
                ? "Procesando..."
                : otpSent
                  ? "Verificar código e ingresar"
                  : "Enviar código por SMS"}
            </button>
          </form>
        )}

        {errorMsg && (
          <p
            role="alert"
            className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200"
          >
            {errorMsg}
          </p>
        )}

        {infoMsg && (
          <p className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2.5 text-xs text-emerald-200">
            {infoMsg}
          </p>
        )}
      </GlassCard>

      <div className="text-center">
        <Link
          href="/staff/login"
          className="text-xs text-zinc-400 underline decoration-white/25 underline-offset-4 transition hover:text-[#FF8A3D]"
        >
          ¿Sos parte del staff? Ingresá acá
        </Link>
      </div>
    </div>
  );
}
