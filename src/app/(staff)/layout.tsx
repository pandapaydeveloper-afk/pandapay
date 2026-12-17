import Link from "next/link";
import type { ReactNode } from "react";
import { PandaLogo } from "@/components/brand/PandaLogo";
import { StatusBadge } from "@/components/ui/StatusBadge";

export default function StaffLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col px-4 py-6">
      <header className="mb-6 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5">
          <PandaLogo variant="icon" />
          <span className="text-sm font-bold text-white">PandaPay Staff</span>
        </Link>
        <StatusBadge label="Acceso Operativo" tone="orange" />
      </header>
      <div className="flex-1">{children}</div>
    </div>
  );
}
