"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";

export function StaffLoginForm() {
  const router = useRouter();
  const [venueCode, setVenueCode] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/staff-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ venueCode, username, password }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        redirectTo?: string;
        error?: string;
      };

      if (!res.ok || !data.redirectTo) {
        setErrorMsg(data.error ?? "No se pudo iniciar sesión.");
        return;
      }

      router.push(data.redirectTo);
      router.refresh();
    } catch {
      setErrorMsg("Error de conexión al verificar credenciales.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <GlassCard accent="orange" className="space-y-4">
      <div className="space-y-1.5">
        <StatusBadge label="Credenciales internas sin email" tone="violet" />
        <h1 className="text-xl font-bold text-white">Ingreso del Staff</h1>
        <p className="text-xs text-zinc-300">
          Ingresá el código del boliche, tu usuario interno y la contraseña
          asignada por el dueño. No existe registro público de empleados.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="space-y-1">
          <label className="block text-xs font-medium text-zinc-300">
            Código del boliche
          </label>
          <input
            type="text"
            required
            value={venueCode}
            onChange={(e) => setVenueCode(e.target.value.toUpperCase())}
            placeholder="Ej: NEON01"
            className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 font-mono text-sm uppercase text-white placeholder:text-zinc-500 focus:border-[#FF6B2B] focus:outline-none"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-zinc-300">
            Usuario interno
          </label>
          <input
            type="text"
            required
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase())}
            placeholder="Ej: barra_lucas"
            className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 font-mono text-sm lowercase text-white placeholder:text-zinc-500 focus:border-[#FF6B2B] focus:outline-none"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-zinc-300">
            Contraseña
          </label>
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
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
          {loading ? "Verificando acceso..." : "Ingresar al turno"}
        </button>
      </form>
    </GlassCard>
  );
}
