"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AppleLogo,
  FacebookLogo,
  GoogleLogo,
} from "@/components/auth/OAuthLogos";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { validateClientIdentityProfile } from "@/modules/auth/contracts";
import {
  startOAuthSignIn,
  type OAuthProviderId,
} from "@/modules/auth/oauth";

type AuthFlowMode = "login" | "signup";
type AuthMethodTab = "email" | "phone";
type LoginEmailVariant = "password" | "magic";

const CALLBACK_ERROR_LABELS: Record<string, string> = {
  missing_code: "No se recibió el código de autorización del proveedor.",
  auth_callback_failed:
    "No pudimos validar tu sesión con el proveedor. Probá nuevamente.",
  supabase_not_configured:
    "Supabase Auth no está configurado en este entorno.",
};

export function ClientLoginForm({
  nextPath,
  initialMode = "login",
  initialError,
}: {
  nextPath: string;
  initialMode?: AuthFlowMode;
  initialError?: string | null;
}) {
  const router = useRouter();
  const [flowMode, setFlowMode] = useState<AuthFlowMode>(initialMode);
  const [tab, setTab] = useState<AuthMethodTab>("email");
  const [loginVariant, setLoginVariant] =
    useState<LoginEmailVariant>("password");

  const [fullName, setFullName] = useState("");
  const [age, setAge] = useState("");
  const [dni, setDni] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [phone, setPhone] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    initialError
      ? (CALLBACK_ERROR_LABELS[initialError] ??
          "No se pudo completar el inicio de sesión.")
      : null,
  );
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  function safeNext(): string {
    if (!nextPath.startsWith("/") || nextPath.startsWith("//")) {
      return "/explorar";
    }
    return nextPath;
  }

  async function handleOAuth(provider: OAuthProviderId) {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const result = await startOAuthSignIn(provider, safeNext());
      if (!result.ok) {
        setErrorMsg(result.error);
        setLoading(false);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Error de autenticación.",
      );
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

      if (flowMode === "signup") {
        const identity = validateClientIdentityProfile({
          fullName,
          age,
          dni,
        });
        if (!identity.ok) {
          setErrorMsg(identity.error);
          return;
        }

        const callbackUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext())}`;
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: callbackUrl,
            data: {
              full_name: identity.data.fullName,
              age: identity.data.age,
              dni: identity.data.dni,
            },
          },
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        if (data.session) {
          await fetch("/api/auth/complete-profile", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(identity.data),
          }).catch(() => {});
          router.push(safeNext());
          router.refresh();
        } else {
          setInfoMsg("Usuario creado. Revisá tu correo para confirmar el acceso.");
        }
        return;
      }

      if (loginVariant === "magic") {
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
      setErrorMsg(
        err instanceof Error ? err.message : "Error al procesar el acceso.",
      );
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
        {/* Separación clara entre Ya sos usuario y Crear usuario */}
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-black/40 p-1">
          <button
            type="button"
            onClick={() => {
              setFlowMode("signup");
              setErrorMsg(null);
              setInfoMsg(null);
            }}
            className={`cursor-pointer rounded-lg py-2 text-xs font-bold transition ${
              flowMode === "signup"
                ? "bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] text-white"
                : "text-zinc-300 hover:text-white"
            }`}
          >
            Crear usuario
          </button>
          <button
            type="button"
            onClick={() => {
              setFlowMode("login");
              setErrorMsg(null);
              setInfoMsg(null);
            }}
            className={`cursor-pointer rounded-lg py-2 text-xs font-bold transition ${
              flowMode === "login"
                ? "bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] text-white"
                : "text-zinc-300 hover:text-white"
            }`}
          >
            Ya sos usuario
          </button>
        </div>

        <div className="space-y-1.5">
          <StatusBadge
            label={flowMode === "signup" ? "Nuevo usuario" : "Iniciar sesión"}
            tone={flowMode === "signup" ? "orange" : "violet"}
          />
          <h1 className="text-2xl font-bold text-white">
            {flowMode === "signup"
              ? "Creá tu cuenta en PandaPay"
              : "Ingresá a PandaPay"}
          </h1>
          <p className="text-xs text-zinc-300">
            {flowMode === "signup"
              ? "Registrate en segundos para descubrir boliches y comprar tus QR."
              : "Accedé con tu cuenta para ver boliches cercanos y tus QR."}
          </p>
        </div>

        {/* Botones OAuth con logos de Google, Apple y Facebook */}
        <div className="space-y-2">
          <p className="text-center text-xs text-zinc-300">
            o también podés registrarte con
          </p>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => handleOAuth("google")}
              className="glass-pill inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs font-semibold text-white transition hover:bg-white/10 disabled:opacity-60"
            >
              <GoogleLogo />
              <span>Google</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleOAuth("apple")}
              className="glass-pill inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs font-semibold text-white transition hover:bg-white/10 disabled:opacity-60"
            >
              <AppleLogo />
              <span>Apple</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleOAuth("facebook")}
              className="glass-pill inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs font-semibold text-white transition hover:bg-white/10 disabled:opacity-60"
            >
              <FacebookLogo />
              <span>Facebook</span>
            </button>
          </div>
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
                ? "bg-white/15 text-white"
                : "text-zinc-400 hover:text-white"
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
                ? "bg-white/15 text-white"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            Número de teléfono
          </button>
        </div>

        {tab === "email" ? (
          <form onSubmit={handleEmailSubmit} className="space-y-3">
            {flowMode === "login" && (
              <div className="flex flex-wrap gap-2 text-xs">
                {(
                  [
                    ["password", "Con contraseña"],
                    ["magic", "Enlace mágico"],
                  ] as const
                ).map(([variant, label]) => (
                  <button
                    key={variant}
                    type="button"
                    onClick={() => setLoginVariant(variant)}
                    className={`cursor-pointer rounded-full border px-3 py-1 transition ${
                      loginVariant === variant
                        ? "border-[#FF6B2B]/60 bg-[#FF6B2B]/20 text-[#FF8A3D]"
                        : "border-white/10 text-zinc-400 hover:text-white"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {flowMode === "signup" && (
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-zinc-300">
                    Nombre completo *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ej. Sofía Martínez"
                    className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#A855F7] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-zinc-300">
                      Edad (18+) *
                    </label>
                    <input
                      type="number"
                      required
                      min={18}
                      max={110}
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      placeholder="Ej. 23"
                      className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#A855F7] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-zinc-300">
                      DNI *
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      pattern="[0-9.\s]{7,12}"
                      value={dni}
                      onChange={(e) => setDni(e.target.value)}
                      placeholder="Ej. 40123456"
                      className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-zinc-500 focus:border-[#A855F7] focus:outline-none"
                    />
                  </div>
                </div>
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

            {(flowMode === "signup" || loginVariant !== "magic") && (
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
                : flowMode === "signup"
                  ? "Crear usuario"
                  : loginVariant === "magic"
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
