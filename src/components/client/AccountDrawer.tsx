"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PandaLogo } from "@/components/brand/PandaLogo";
import { SupportAiChat } from "@/components/support/SupportAiChat";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { validateClientIdentityProfile } from "@/modules/auth/contracts";

export const PANDAPAY_SUPPORT_EMAIL = "contacto@paypanda.online";

export const ACCOUNT_DRAWER_MENU_ORDER = [
  "Datos personales",
  "Quiénes somos",
  "Soporte técnico (PANDA)",
  "Contacto por email",
  "Cerrar sesión",
] as const;

export interface AccountDrawerUser {
  fullName: string;
  age: number | null;
  dni: string;
  email: string | null;
  phone: string | null;
}

type DrawerSection = "menu" | "profile" | "about" | "support";

export function AccountDrawer({ user }: { user: AccountDrawerUser }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState<DrawerSection>("menu");

  // Estado editable de Datos personales
  const [fullName, setFullName] = useState(user.fullName);
  const [age, setAge] = useState(user.age ? String(user.age) : "");
  const [dni, setDni] = useState(user.dni);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileFeedback, setProfileFeedback] = useState<string | null>(null);

  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    setFullName(user.fullName);
    setAge(user.age ? String(user.age) : "");
    setDni(user.dni);
  }, [user.fullName, user.age, user.dni]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function openDrawer() {
    setSection("menu");
    setProfileError(null);
    setProfileFeedback(null);
    setOpen(true);
  }

  function closeDrawer() {
    setOpen(false);
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileError(null);
    setProfileFeedback(null);

    const validation = validateClientIdentityProfile({ fullName, age, dni });
    if (!validation.ok) {
      setProfileError(validation.error);
      return;
    }

    setSavingProfile(true);
    try {
      const res = await fetch("/api/auth/complete-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validation.data),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setProfileError(data.error ?? "No se pudieron actualizar tus datos.");
        return;
      }
      setProfileFeedback("Datos personales actualizados correctamente.");
      router.refresh();
    } catch {
      setProfileError("Error de conexión al guardar tus datos.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      setOpen(false);
      router.push("/");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={openDrawer}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="glass-pill cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/10"
      >
        Mi cuenta
      </button>

      {/* Capa superior semitransparente con fondo principal visible y difuminado */}
      <div
        aria-hidden={!open}
        className={`fixed inset-0 z-50 transition-opacity duration-300 ease-out ${
          open
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        }`}
      >
        {/* Backdrop difuminado clicable */}
        <div
          onClick={closeDrawer}
          className="absolute inset-0 bg-[#0B0A10]/60 backdrop-blur-md"
        />

        {/* Panel lateral deslizable de izquierda a derecha */}
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="Mi cuenta"
          className={`relative flex h-full w-[86vw] max-w-sm flex-col justify-between border-r border-white/15 bg-[#0B0A10]/92 p-5 shadow-[16px_0_48px_rgba(0,0,0,0.75)] backdrop-blur-2xl transition-transform duration-300 ease-out ${
            open ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="space-y-5 overflow-y-auto pr-0.5">
            {/* Cabecera del Drawer */}
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <PandaLogo variant="icon" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-extrabold text-white">
                    {user.fullName || "Mi cuenta PandaPay"}
                  </p>
                  <p className="truncate text-[11px] text-zinc-400">
                    {user.email || user.phone || "Usuario verificado"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeDrawer}
                aria-label="Cerrar panel Mi cuenta"
                className="glass-pill shrink-0 cursor-pointer rounded-xl px-2.5 py-1.5 text-xs font-semibold text-zinc-300 hover:text-white"
              >
                ✕
              </button>
            </div>

            {/* Vista 1: Lista vertical en orden estricto */}
            {section === "menu" && (
              <nav aria-label="Opciones de Mi cuenta" className="space-y-2.5">
                {/* 1. Datos personales */}
                <button
                  type="button"
                  onClick={() => {
                    setProfileError(null);
                    setProfileFeedback(null);
                    setSection("profile");
                  }}
                  className="glass-card flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-left transition hover:border-[#FF6B2B]/50 hover:bg-white/[0.09]"
                >
                  <div>
                    <p className="text-sm font-bold text-white">
                      Datos personales
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      Visualizá y editá nombre, edad y DNI
                    </p>
                  </div>
                  <span className="text-xs font-bold text-[#FF8A3D]">›</span>
                </button>

                {/* 2. Quiénes somos */}
                <button
                  type="button"
                  onClick={() => setSection("about")}
                  className="glass-card flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-left transition hover:border-[#A855F7]/50 hover:bg-white/[0.09]"
                >
                  <div>
                    <p className="text-sm font-bold text-white">
                      Quiénes somos
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      Conocé PandaPay y nuestra propuesta
                    </p>
                  </div>
                  <span className="text-xs font-bold text-[#C4B5FD]">›</span>
                </button>

                {/* 3. Soporte técnico (PANDA) */}
                <button
                  type="button"
                  onClick={() => setSection("support")}
                  className="glass-card flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-left transition hover:border-[#FF6B2B]/50 hover:bg-white/[0.09]"
                >
                  <div>
                    <p className="text-sm font-bold text-white">
                      Soporte técnico (PANDA)
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      Chateá con PANDA sobre tus QRs y compras
                    </p>
                  </div>
                  <StatusBadge label="Asistente" tone="orange" />
                </button>

                {/* 4. Contacto por email */}
                <a
                  href={`mailto:${PANDAPAY_SUPPORT_EMAIL}?subject=${encodeURIComponent("Consulta PandaPay")}`}
                  className="glass-card flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-left transition hover:border-[#FF6B2B]/50 hover:bg-white/[0.09]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white">
                      Contacto por email
                    </p>
                    <p className="truncate font-mono text-[11px] text-[#FF8A3D]">
                      {PANDAPAY_SUPPORT_EMAIL}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-[#FF8A3D]">↗</span>
                </a>

                {/* 5. Cerrar sesión */}
                <button
                  type="button"
                  disabled={signingOut}
                  onClick={() => void handleSignOut()}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/15 px-4 py-3.5 text-left transition hover:bg-rose-500/25 disabled:opacity-60"
                >
                  <div>
                    <p className="text-sm font-bold text-rose-200">
                      {signingOut ? "Cerrando sesión..." : "Cerrar sesión"}
                    </p>
                    <p className="text-[11px] text-rose-200/75">
                      Salir de tu cuenta actual
                    </p>
                  </div>
                  <span className="text-xs font-bold text-rose-200">→</span>
                </button>
              </nav>
            )}

            {/* Subvista 1: Datos personales */}
            {section === "profile" && (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => setSection("menu")}
                  className="glass-pill cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/10"
                >
                  ← Volver a Mi cuenta
                </button>

                <div>
                  <h2 className="text-base font-extrabold text-white">
                    Datos personales
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Esta información identifica tus entradas y consumiciones en
                    puerta y barra.
                  </p>
                </div>

                {profileError && (
                  <p
                    role="alert"
                    className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200"
                  >
                    {profileError}
                  </p>
                )}
                {profileFeedback && (
                  <p className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-200">
                    {profileFeedback}
                  </p>
                )}

                <form onSubmit={handleSaveProfile} className="space-y-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="drawer-fullname"
                      className="block text-xs font-medium text-zinc-300"
                    >
                      Nombre completo
                    </label>
                    <input
                      id="drawer-fullname"
                      type="text"
                      required
                      minLength={3}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-black/45 px-3 py-2 text-sm text-white focus:border-[#FF6B2B] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label
                        htmlFor="drawer-age"
                        className="block text-xs font-medium text-zinc-300"
                      >
                        Edad (18+)
                      </label>
                      <input
                        id="drawer-age"
                        type="number"
                        required
                        min={18}
                        max={110}
                        value={age}
                        onChange={(e) => setAge(e.target.value)}
                        className="w-full rounded-xl border border-white/15 bg-black/45 px-3 py-2 font-mono text-sm text-white focus:border-[#FF6B2B] focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="drawer-dni"
                        className="block text-xs font-medium text-zinc-300"
                      >
                        DNI
                      </label>
                      <input
                        id="drawer-dni"
                        type="text"
                        inputMode="numeric"
                        required
                        value={dni}
                        onChange={(e) => setDni(e.target.value)}
                        className="w-full rounded-xl border border-white/15 bg-black/45 px-3 py-2 font-mono text-sm text-white focus:border-[#FF6B2B] focus:outline-none"
                      />
                    </div>
                  </div>

                  {(user.email || user.phone) && (
                    <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11px] text-zinc-400">
                      {user.email && <p>Correo: {user.email}</p>}
                      {user.phone && <p>Teléfono: {user.phone}</p>}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="btn-pandapay-primary w-full cursor-pointer rounded-xl px-4 py-2.5 text-xs font-bold text-white disabled:opacity-60"
                  >
                    {savingProfile ? "Guardando..." : "Guardar cambios"}
                  </button>
                </form>
              </div>
            )}

            {/* Subvista 2: Quiénes somos */}
            {section === "about" && (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => setSection("menu")}
                  className="glass-pill cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/10"
                >
                  ← Volver a Mi cuenta
                </button>

                <div className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-4">
                  <div className="flex items-center gap-2.5">
                    <PandaLogo variant="icon" />
                    <div>
                      <h2 className="text-base font-extrabold text-white">
                        PandaPay
                      </h2>
                      <p className="text-[11px] text-[#FF8A3D]">
                        Tu trago, tu entrada, tu noche
                      </p>
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-zinc-200">
                    Somos la plataforma tecnológica diseñada para digitalizar la
                    experiencia nocturna. Descubrí boliches cercanos, comprá tus
                    entradas y consumiciones anticipadas desde el celular y
                    validá cada pase con códigos QR individuales al instante,
                    sin colas ni demoras.
                  </p>
                  <p className="text-xs leading-relaxed text-zinc-300">
                    Cada establecimiento opera de forma segura con cobros
                    respaldados por Mercado Pago y validación dedicada en puerta
                    y barra.
                  </p>
                </div>
              </div>
            )}

            {/* Subvista 3: Soporte técnico con PANDA IA */}
            {section === "support" && (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setSection("menu")}
                  className="glass-pill cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/10"
                >
                  ← Volver a Mi cuenta
                </button>

                <SupportAiChat
                  audience="client"
                  personName={user.fullName}
                  compact
                />
              </div>
            )}
          </div>

          <p className="border-t border-white/10 pt-3 text-center text-[11px] text-zinc-500">
            PandaPay • Experiencias nocturnas sin filas
          </p>
        </aside>
      </div>
    </>
  );
}
