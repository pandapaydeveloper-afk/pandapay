import Link from "next/link";
import { QuickOAuthButtons } from "@/components/auth/QuickOAuthButtons";
import { InteractivePandaToken } from "@/components/brand/InteractivePandaToken";
import { DynamicNightBackdrop } from "@/components/client/DynamicNightBackdrop";
import { StaffOrVenueModal } from "@/components/client/StaffOrVenueModal";
import { redirectIfAuthenticatedFromLanding } from "@/modules/auth/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  await redirectIfAuthenticatedFromLanding();

  return (
    <main className="relative mx-auto flex min-h-screen w-full max-w-md flex-col justify-between px-5 py-8 sm:max-w-lg sm:px-6">
      <DynamicNightBackdrop />

      {/* Espacio superior limpio */}
      <div className="h-2" aria-hidden="true" />

      {/* Centro protagonista: Ficha maciza + PandaPay + CTAs esenciales */}
      <section className="my-6 flex flex-col items-center space-y-8 text-center">
        <InteractivePandaToken />

        <div className="flex w-full max-w-xs flex-col gap-3">
          <Link
            href="/login?mode=signup"
            className="btn-pandapay-primary w-full rounded-2xl px-5 py-3.5 text-center text-sm font-bold text-white transition hover:opacity-95"
          >
            Crear usuario
          </Link>

          <Link
            href="/login?mode=login"
            className="glass-card w-full rounded-2xl px-5 py-3.5 text-center text-sm font-semibold text-white transition hover:bg-white/10"
          >
            Ya sos usuario
          </Link>

          <div className="pt-1">
            <QuickOAuthButtons />
          </div>
        </div>
      </section>

      {/* Footer exclusivo con enlace unificado */}
      <footer className="flex flex-col items-center border-t border-white/10 pt-5 text-center">
        <StaffOrVenueModal />
      </footer>
    </main>
  );
}
