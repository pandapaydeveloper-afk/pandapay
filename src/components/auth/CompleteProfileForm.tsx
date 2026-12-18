"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { validateClientIdentityProfile } from "@/modules/auth/contracts";

export function CompleteProfileForm({
  initialFullName,
  initialAge,
  initialDni,
  nextPath,
}: {
  initialFullName: string;
  initialAge: number | null;
  initialDni: string;
  nextPath: string;
}) {
  const router = useRouter();
  const [fullName, setFullName] = useState(initialFullName);
  const [age, setAge] = useState(initialAge ? String(initialAge) : "");
  const [dni, setDni] = useState(initialDni);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    const validation = validateClientIdentityProfile({ fullName, age, dni });
    if (!validation.ok) {
      setErrorMsg(validation.error);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/complete-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validation.data),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudieron guardar tus datos.");
        return;
      }

      const safeNext =
        nextPath.startsWith("/") && !nextPath.startsWith("//")
          ? nextPath
          : "/explorar";
      router.push(safeNext);
      router.refresh();
    } catch {
      setErrorMsg("Error de conexión al guardar tus datos.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <GlassCard accent="orange" className="space-y-5">
      <div className="space-y-1.5">
        <StatusBadge label="Primer acceso obligatorio" tone="orange" />
        <h1 className="text-2xl font-bold text-white">
          Completá tus datos para ingresar
        </h1>
        <p className="text-xs text-zinc-300">
          Para validar tu identidad en puerta y barra te pedimos por única vez
          tu nombre completo, edad y DNI.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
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
            className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#FF6B2B] focus:outline-none"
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
              className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#FF6B2B] focus:outline-none"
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
              className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-zinc-500 focus:border-[#FF6B2B] focus:outline-none"
            />
          </div>
        </div>

        {errorMsg && (
          <p
            role="alert"
            className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200"
          >
            {errorMsg}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="btn-pandapay-primary w-full cursor-pointer rounded-xl px-4 py-3 text-sm font-bold text-white transition hover:opacity-95 disabled:opacity-60"
        >
          {loading ? "Guardando datos..." : "Confirmar y continuar"}
        </button>
      </form>
    </GlassCard>
  );
}
