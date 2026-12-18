import Link from "next/link";
import { PandaLogo } from "@/components/brand/PandaLogo";
import { ClientLoginForm } from "@/components/auth/ClientLoginForm";

export default async function ClientLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; mode?: string }>;
}) {
  const params = await searchParams;
  const nextPath = params.next ?? "/explorar";
  const initialMode = params.mode === "signup" ? "signup" : "login";

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-between px-4 py-8">
      <header className="flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5">
          <PandaLogo variant="icon" priority />
          <span className="text-base font-bold text-white">PandaPay</span>
        </Link>
      </header>

      <section className="my-8">
        <ClientLoginForm nextPath={nextPath} initialMode={initialMode} />
      </section>

      <footer className="text-center text-[11px] text-zinc-500">
        PandaPay • Acceso seguro mediante Supabase Auth
      </footer>
    </main>
  );
}
