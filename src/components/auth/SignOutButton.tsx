"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

interface SignOutButtonProps {
  redirectTo?: string;
  className?: string;
  label?: string;
}

export function SignOutButton({
  redirectTo = "/",
  className = "",
  label = "Cerrar sesión",
}: SignOutButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleSignOut() {
    setLoading(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push(redirectTo);
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleSignOut}
      disabled={loading}
      className={`glass-pill cursor-pointer rounded-xl px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-white/10 disabled:opacity-60 ${className}`}
    >
      {loading ? "Saliendo..." : label}
    </button>
  );
}
