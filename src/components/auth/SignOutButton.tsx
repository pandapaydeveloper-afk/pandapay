"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

interface SignOutButtonProps {
  redirectTo?: string;
  className?: string;
  label?: string;
  confirmStaffLogout?: boolean;
}

export function SignOutButton({
  redirectTo = "/",
  className = "",
  label = "Cerrar sesión",
  confirmStaffLogout = false,
}: SignOutButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  async function executeSignOut() {
    setLoading(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      setConfirmOpen(false);
      router.push(redirectTo);
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  function handleClick() {
    if (confirmStaffLogout) {
      setConfirmOpen(true);
      return;
    }
    void executeSignOut();
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        disabled={loading}
        className={`glass-pill cursor-pointer rounded-xl px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-white/10 disabled:opacity-60 ${className}`}
      >
        {loading ? "Saliendo..." : label}
      </button>

      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          onClick={() => !loading && setConfirmOpen(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="staff-logout-title"
            aria-describedby="staff-logout-desc"
            onClick={(e) => e.stopPropagation()}
            className="glass-card w-full max-w-sm space-y-4 rounded-3xl border border-white/20 bg-[#12101B]/95 p-5 shadow-2xl"
          >
            <div className="space-y-1.5">
              <h2
                id="staff-logout-title"
                className="text-base font-extrabold text-white"
              >
                ¿Estás seguro que querés cerrar sesión?
              </h2>
              <p
                id="staff-logout-desc"
                className="text-xs leading-relaxed text-zinc-300"
              >
                Al cerrar sesión{" "}
                <strong className="text-[#FF8A3D]">
                  quedará registrado tu horario exacto de deslogueo
                </strong>{" "}
                en la auditoría del boliche.
              </p>
            </div>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={loading}
                onClick={() => setConfirmOpen(false)}
                className="glass-pill cursor-pointer rounded-xl px-4 py-2.5 text-xs font-semibold text-zinc-200 hover:bg-white/10 disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void executeSignOut()}
                className="btn-pandapay-primary cursor-pointer rounded-xl px-4 py-2.5 text-xs font-bold text-white disabled:opacity-60"
              >
                {loading
                  ? "Registrando salida..."
                  : "Confirmar cierre de sesión"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
