import Link from "next/link";
import type { ReactNode } from "react";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { PandaLogo } from "@/components/brand/PandaLogo";
import { StatusBadge } from "@/components/ui/StatusBadge";

const ADMIN_NAV = [
  { href: "/admin", label: "Resumen" },
  { href: "/admin/boliche", label: "Boliche" },
  { href: "/admin/entradas", label: "Entradas" },
  { href: "/admin/consumiciones", label: "Consumiciones" },
  { href: "/admin/equipo", label: "Equipo" },
  { href: "/admin/finanzas", label: "Finanzas" },
  { href: "/admin/auditoria", label: "Auditoría" },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto min-h-screen w-full max-w-6xl px-4 py-6 sm:px-6">
      <header className="glass-card mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl px-5 py-3.5">
        <Link href="/" className="flex items-center gap-3">
          <PandaLogo variant="icon" />
          <div>
            <p className="text-sm font-bold text-white">Panel del Boliche</p>
            <p className="text-xs text-zinc-400">
              Aislado por establecimiento (Multi-tenant)
            </p>
          </div>
        </Link>

        <nav className="flex flex-wrap items-center gap-2">
          {ADMIN_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="glass-pill rounded-xl px-3 py-1.5 text-xs font-semibold text-zinc-200 transition hover:bg-white/10"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <StatusBadge label="Dueño / Encargados" tone="violet" />
          <SignOutButton redirectTo="/login" />
        </div>
      </header>
      {children}
    </div>
  );
}
