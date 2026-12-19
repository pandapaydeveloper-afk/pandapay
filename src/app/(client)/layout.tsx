import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { PandaLogo } from "@/components/brand/PandaLogo";
import { AccountDrawer } from "@/components/client/AccountDrawer";
import { isClientProfileComplete } from "@/modules/auth/contracts";
import { getAuthenticatedActor } from "@/modules/auth/server";
import { getAvailableQrCount } from "@/modules/qr/wallet";

export default async function ClientLayout({
  children,
}: {
  children: ReactNode;
}) {
  const actor = await getAuthenticatedActor();
  if (actor && !isClientProfileComplete(actor.profile)) {
    redirect("/completar-perfil");
  }

  const availableQrCount = actor
    ? await getAvailableQrCount(actor.profile.id)
    : 0;
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col px-4 py-5 sm:max-w-xl">
      <header className="mb-5 flex items-center justify-between gap-3">
        <Link href="/explorar" className="flex items-center gap-2.5">
          <PandaLogo variant="icon" />
          <span className="text-base font-bold tracking-tight text-white">
            PandaPay
          </span>
        </Link>
        <div className="flex items-center gap-2.5">
          <Link
            href="/mis-qr"
            className="glass-pill relative rounded-xl px-3.5 py-1.5 text-xs font-semibold text-[#FF8A3D] hover:bg-white/10"
          >
            Mis QRs
            {actor && (
              <span
                aria-label={`${availableQrCount} QRs disponibles`}
                className={`absolute -top-2 -right-2 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-extrabold text-white shadow-md ${
                  availableQrCount > 0
                    ? "bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED]"
                    : "border border-white/20 bg-zinc-800 text-zinc-300"
                }`}
              >
                {availableQrCount}
              </span>
            )}
          </Link>
          {actor ? (
            <AccountDrawer
              user={{
                fullName: actor.profile.full_name ?? "",
                age: actor.profile.age ?? null,
                dni: actor.profile.dni ?? "",
                email: actor.profile.email ?? null,
                phone: actor.profile.phone ?? null,
              }}
            />
          ) : (
            <Link
              href="/login"
              className="glass-pill rounded-xl px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10"
            >
              Ingresar
            </Link>
          )}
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
