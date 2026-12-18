import { SignOutButton } from "@/components/auth/SignOutButton";
import { MfaSetupCard } from "@/components/superadmin/MfaSetupCard";
import {
  SuperadminConsole,
  type SuperadminAuditRow,
  type SuperadminModeRequestRow,
  type SuperadminVenueRow,
} from "@/components/superadmin/SuperadminConsole";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireSuperadminActor } from "@/modules/auth/server";
import type {
  GlobalSettings,
  Venue,
  VenuePaymentModeRequest,
  VenuePaymentSettings,
} from "@/types/domain";

export default async function SuperadminPage() {
  const actor = await requireSuperadminActor();
  const admin = createSupabaseAdminClient();

  const [
    { data: venuesData },
    { data: paymentSettingsData },
    { data: membershipsData },
    { data: modeRequestsData },
    { data: globalSettingsData },
    { data: auditData },
  ] = await Promise.all([
    admin.from("venues").select("*").order("created_at", { ascending: false }),
    admin.from("venue_payment_settings").select("*"),
    admin
      .from("venue_memberships")
      .select("venue_id, role, status, profiles(email)")
      .eq("role", "owner")
      .eq("status", "active"),
    admin
      .from("venue_payment_mode_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(20),
    admin.from("global_settings").select("*").eq("id", 1).single(),
    admin
      .from("audit_logs")
      .select("id, venue_id, actor_role, action, entity_type, entity_id, created_at")
      .order("created_at", { ascending: false })
      .limit(25),
  ]);

  const venuesList = (venuesData ?? []) as Venue[];
  const settingsByVenueId = new Map<string, VenuePaymentSettings>();
  for (const ps of (paymentSettingsData ?? []) as VenuePaymentSettings[]) {
    settingsByVenueId.set(ps.venue_id, ps);
  }

  const ownersByVenueId = new Map<string, string[]>();
  for (const row of membershipsData ?? []) {
    const vId = row.venue_id as string;
    const profileObj = row.profiles as unknown as { email?: string | null } | null;
    if (profileObj?.email) {
      const list = ownersByVenueId.get(vId) ?? [];
      list.push(profileObj.email);
      ownersByVenueId.set(vId, list);
    }
  }

  const venueRows: SuperadminVenueRow[] = venuesList.map((venue) => ({
    venue,
    paymentSettings: settingsByVenueId.get(venue.id) ?? null,
    ownerEmails: ownersByVenueId.get(venue.id) ?? [],
  }));

  const venueMap = new Map(venuesList.map((v) => [v.id, v]));
  const modeRequests: SuperadminModeRequestRow[] = (
    (modeRequestsData ?? []) as VenuePaymentModeRequest[]
  ).map((req) => ({
    ...req,
    venue_name: venueMap.get(req.venue_id)?.name ?? "Boliche",
    venue_code: venueMap.get(req.venue_id)?.venue_code ?? "",
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">
            Consola Global de PandaPay
          </h1>
          <p className="text-xs text-zinc-400">
            Sesión privada: {actor.profile.email}
          </p>
        </div>
        <SignOutButton redirectTo="/superadmin/login" />
      </div>

      <MfaSetupCard />

      <SuperadminConsole
        venues={venueRows}
        modeRequests={modeRequests}
        globalSettings={globalSettingsData as GlobalSettings}
        recentAudits={(auditData ?? []) as SuperadminAuditRow[]}
      />
    </div>
  );
}
