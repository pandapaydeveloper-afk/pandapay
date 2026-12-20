import Link from "next/link";
import { redirect } from "next/navigation";
import { ClientLoginForm } from "@/components/auth/ClientLoginForm";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { PandaLogo } from "@/components/brand/PandaLogo";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { isClientProfileComplete } from "@/modules/auth/contracts";
import { getAuthenticatedActor } from "@/modules/auth/server";

export default async function ClientLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; mode?: string; error?: string }>;
}) {
  const params = await searchParams;
  const rawNext = params.next;
  const nextPath =
    rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//")
      ? rawNext
      : "/explorar";
  const initialMode = params.mode === "signup" ? "signup" : "login";
  const initialError = params.error ?? null;

  const actor = await getAuthenticatedActor();
  if (actor) {
    if (!isClientProfileComplete(actor.profile)) {
      redirect(`/completar-perfil?next=${encodeURIComponent(nextPath)}`);
    }
    if (rawNext && rawNext !== "/login") {
      redirect(nextPath);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-between px-4 py-8">
      <header className="flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5">
          <PandaLogo variant="icon" priority />
          <span className="text-base font-bold text-white">PandaPay</span>
        </Link>
      </header>

      <section className="my-8">
        {actor ? (
          <GlassCard accent="violet" className="space-y-4">
            <div className="space-y-1">
              <StatusBadge label="Sesión activa" tone="success" />
              <h1 className="text-xl font-bold text-white">
                {actor.profile.full_name || "Mi cuenta PandaPay"}
              </h1>
              <p className="text-xs text-zinc-300">
                {actor.profile.email || actor.profile.phone}
                {actor.profile.dni ? ` • DNI ${actor.profile.dni}` : ""}
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <Link
                href="/mis-qr"
                className="btn-pandapay-primary rounded-xl px-4 py-2.5 text-xs font-bold text-white"
              >
                Ir a Mis QR
              </Link>
              <Link
                href="/mis-compras"
                className="glass-pill rounded-xl px-4 py-2.5 text-xs font-semibold text-[#FF8A3D] hover:bg-white/10"
              >
                Historial de compras
              </Link>
              <Link
                href="/explorar"
                className="glass-pill rounded-xl px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
              >
                Explorar boliches
              </Link>
              <SignOutButton redirectTo="/login" />
            </div>
          </GlassCard>
        ) : (
          <ClientLoginForm
            nextPath={nextPath}
            initialMode={initialMode}
            initialError={initialError}
          />
        )}
      </section>

      <footer className="text-center text-[11px] text-zinc-500">
        PandaPay • Acceso seguro mediante Supabase Auth
      </footer>
    </main>
  );
}
