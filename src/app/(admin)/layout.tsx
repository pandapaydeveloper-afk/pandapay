import { cookies } from "next/headers";
import Link from "next/link";
import type { ReactNode } from "react";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { AdminSupportFloatingButton } from "@/components/admin/AdminSupportFloatingButton";
import { PandaLogo } from "@/components/brand/PandaLogo";
import {
  SuperadminVenueSwitcher,
  type SwitchableVenueItem,
} from "@/components/superadmin/SuperadminVenueSwitcher";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { isSuperadminActor } from "@/lib/permissions/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  getAuthenticatedActor,
  SUPERADMIN_ADMIN_VENUE_COOKIE,
} from "@/modules/auth/server";

const ADMIN_NAV = [
  { href: "/admin", label: "Resumen" },
  { href: "/admin/boliche", label: "Boliche" },
  { href: "/admin/carrusel", label: "Carrusel" },
  { href: "/admin/horarios", label: "Horarios" },
  { href: "/admin/entradas", label: "Entradas" },
  { href: "/admin/consumiciones", label: "Consumiciones" },
  { href: "/admin/consumiciones/preventa", label: "Preventa Barra" },
  { href: "/admin/cortesias", label: "Dar Free" },
  { href: "/admin/equipo", label: "Equipo" },
  { href: "/admin/finanzas", label: "Finanzas" },
  { href: "/admin/auditoria", label: "Auditoría" },
];

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const actor = await getAuthenticatedActor();
  const isSuperadmin = Boolean(actor && isSuperadminActor(actor.security));

  let switchableVenues: SwitchableVenueItem[] = [];
  let activeSuperadminVenueId = "";
  let activeVenueName: string | null = null;

  if (isSuperadmin) {
    const admin = createSupabaseAdminClient();
    const [{ data: venues }, cookieStore] = await Promise.all([
      admin
        .from("venues")
        .select("id, name, venue_code, status")
        .order("created_at", { ascending: true }),
      cookies(),
    ]);

    switchableVenues = (venues ?? []) as SwitchableVenueItem[];
    const fromCookie = cookieStore.get(SUPERADMIN_ADMIN_VENUE_COOKIE)?.value;
    const activeVenue =
      switchableVenues.find((v) => v.id === fromCookie) ?? switchableVenues[0];
    activeSuperadminVenueId = activeVenue?.id ?? "";
    activeVenueName = activeVenue?.name ?? null;
  } else if (actor) {
    const adminMembership = actor.security.memberships.find(
      (m) => m.role === "owner" || m.role === "manager",
    );
    if (adminMembership) {
      activeVenueName = actor.venuesById[adminMembership.venue_id]?.name ?? null;
    }
  }

  return (
    <div className="mx-auto min-h-screen w-full max-w-6xl px-4 py-6 sm:px-6">
      {isSuperadmin && switchableVenues.length > 0 && (
        <SuperadminVenueSwitcher
          venues={switchableVenues}
          activeVenueId={activeSuperadminVenueId}
        />
      )}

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
      <AdminSupportFloatingButton
        adminName={actor?.profile.full_name ?? null}
        venueName={activeVenueName}
      />
    </div>
  );
}
