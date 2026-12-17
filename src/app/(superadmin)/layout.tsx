import Link from "next/link";
import type { ReactNode } from "react";
import { PandaLogo } from "@/components/brand/PandaLogo";
import { StatusBadge } from "@/components/ui/StatusBadge";

export default function SuperadminLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="mx-auto min-h-screen w-full max-w-6xl px-4 py-6 sm:px-6">
      <header className="glass-card mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl px-5 py-3.5">
        <Link href="/" className="flex items-center gap-3">
          <PandaLogo variant="icon" />
          <div>
            <p className="text-sm font-bold text-white">
              PandaPay — Superadministrador
            </p>
            <p className="text-xs text-zinc-400">
              Cuenta única privada • Sin registro público • MFA obligatorio
            </p>
          </div>
        </Link>
        <StatusBadge label="Control Global" tone="orange" />
      </header>
      {children}
    </div>
  );
}
