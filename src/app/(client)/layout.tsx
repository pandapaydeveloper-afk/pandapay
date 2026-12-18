import Link from "next/link";
import type { ReactNode } from "react";
import { PandaLogo } from "@/components/brand/PandaLogo";
import { ConnectionBanner } from "@/components/ui/SystemStates";

export default function ClientLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col px-4 py-5 sm:max-w-xl">
      <header className="mb-5 flex items-center justify-between gap-3">
        <Link href="/" className="flex items-center gap-2.5">
          <PandaLogo variant="icon" />
          <span className="text-base font-bold tracking-tight text-white">
            PandaPay
          </span>
        </Link>
        <div className="flex items-center gap-2">
          <ConnectionBanner status="online" />
          <Link
            href="/mis-qr"
            className="glass-pill rounded-xl px-3 py-1.5 text-xs font-semibold text-[#FF8A3D] hover:bg-white/10"
          >
            Mis QR
          </Link>
          <Link
            href="/login"
            className="glass-pill rounded-xl px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10"
          >
            Cuenta
          </Link>
        </div>
      </header>

      <div className="flex-1">{children}</div>

      <footer className="mt-8 border-t border-white/10 pt-4 text-center">
        <Link
          href="/staff/login"
          className="text-xs text-zinc-400 underline decoration-white/20 underline-offset-4 transition hover:text-[#FF8A3D]"
        >
          ¿Sos parte del staff? Ingresá acá
        </Link>
      </footer>
    </div>
  );
}
