import { SignOutButton } from "@/components/auth/SignOutButton";
import { MfaSetupCard } from "@/components/superadmin/MfaSetupCard";
import {
  SuperadminConsole,
  type SuperadminAuditRow,
  type SuperadminModeRequestRow,
  type SuperadminVenueRow,
} from "@/components/superadmin/SuperadminConsole";
import {
  SuperadminSettlementsTray,
  type PendingVenueSettlementItem,
  type SuperadminPayoutRow,
} from "@/components/superadmin/SuperadminSettlementsTray";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireSuperadminActor } from "@/modules/auth/server";
import {
  mapLedgerRowToDto,
  mapPayoutRowToDto,
  summarizeVenueFinance,
  type DbVenueLedgerEntryRow,
  type DbVenuePayoutRow,
} from "@/modules/settlements/contracts";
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
    { data: ledgerData },
    { data: payoutsData },
  ] = await Promise.all([
    admin.from("venues").select("*").order("created_at", { ascending: false }),
    admin.from("venue_payment_settings").select("*"),
    admin
      .from("venue_memberships")
      .select("venue_id, profile_id, role, status")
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
      .select(
        "id, venue_id, actor_role, action, entity_type, entity_id, after_data, created_at",
      )
      .order("created_at", { ascending: false })
      .limit(60),
    admin
      .from("venue_ledger_entries")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(3000),
    admin
      .from("venue_payouts")
      .select("*")
      .order("transferred_at", { ascending: false })
      .limit(30),
  ]);

  const venuesList = (venuesData ?? []) as Venue[];
  const settingsByVenueId = new Map<string, VenuePaymentSettings>();
  for (const ps of (paymentSettingsData ?? []) as VenuePaymentSettings[]) {
    settingsByVenueId.set(ps.venue_id, ps);
  }

  const ownerProfileIds = Array.from(
    new Set((membershipsData ?? []).map((m) => m.profile_id as string)),
  );
  const { data: ownerProfilesData } = ownerProfileIds.length
    ? await admin
        .from("profiles")
        .select("id, email")
        .in("id", ownerProfileIds)
    : { data: [] };

  const ownerEmailById = new Map(
    (ownerProfilesData ?? []).map((p) => [
      p.id as string,
      (p.email as string | null) ?? null,
    ]),
  );

  const ownersByVenueId = new Map<string, string[]>();
  for (const row of membershipsData ?? []) {
    const vId = row.venue_id as string;
    const email = ownerEmailById.get(row.profile_id as string);
    if (email) {
      const list = ownersByVenueId.get(vId) ?? [];
      list.push(email);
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

  const ledgerEntries = ((ledgerData ?? []) as DbVenueLedgerEntryRow[]).map(
    mapLedgerRowToDto,
  );
  const payoutsDtos = ((payoutsData ?? []) as DbVenuePayoutRow[]).map(
    mapPayoutRowToDto,
  );
  const globalSummary = summarizeVenueFinance(ledgerEntries, payoutsDtos);

  const pendingByVenue = new Map<string, PendingVenueSettlementItem>();
  for (const entry of ledgerEntries) {
    if (
      entry.paymentMode !== "centralized" ||
      entry.entryType !== "sale_credit" ||
      entry.settlementStatus !== "pending_transfer"
    ) {
      continue;
    }
    const existing = pendingByVenue.get(entry.venueId);
    const venue = venueMap.get(entry.venueId);
    if (!existing) {
      pendingByVenue.set(entry.venueId, {
        venueId: entry.venueId,
        venueName: venue?.name ?? "Boliche",
        venueCode: venue?.venue_code ?? "",
        pendingCents: entry.netToVenueCents,
        pendingCount: 1,
        oldestPendingAt: entry.createdAt,
      });
    } else {
      existing.pendingCents += entry.netToVenueCents;
      existing.pendingCount += 1;
      if (entry.createdAt < existing.oldestPendingAt) {
        existing.oldestPendingAt = entry.createdAt;
      }
    }
  }

  const pendingQueues = Array.from(pendingByVenue.values()).sort((a, b) =>
    a.oldestPendingAt.localeCompare(b.oldestPendingAt),
  );

  const recentPayouts: SuperadminPayoutRow[] = payoutsDtos.map((p) => {
    const venue = venueMap.get(p.venueId);
    return {
      ...p,
      venueName: venue?.name ?? "Boliche",
      venueCode: venue?.venue_code ?? "",
    };
  });

  const enrichedAudits: SuperadminAuditRow[] = (
    (auditData ?? []) as SuperadminAuditRow[]
  ).map((log) => ({
    ...log,
    venue_name: log.venue_id ? (venueMap.get(log.venue_id)?.name ?? null) : null,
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

      <SuperadminSettlementsTray
        globalSummary={globalSummary}
        pendingQueues={pendingQueues}
        recentPayouts={recentPayouts}
      />

      <SuperadminConsole
        venues={venueRows}
        modeRequests={modeRequests}
        globalSettings={globalSettingsData as GlobalSettings}
        recentAudits={enrichedAudits}
      />
    </div>
  );
}
