import { PaymentModePanel } from "@/components/admin/PaymentModePanel";
import { VenueFinanceDashboard } from "@/components/admin/VenueFinanceDashboard";
import { WhatsAppSupportButton } from "@/components/admin/WhatsAppSupportButton";
import { getPublicEnv } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireVenueAdminContext } from "@/modules/auth/server";
import {
  mapLedgerRowToDto,
  mapPayoutRowToDto,
  summarizeVenueFinance,
  type DbVenueLedgerEntryRow,
  type DbVenuePayoutRow,
} from "@/modules/settlements/contracts";
import type {
  VenuePaymentModeRequest,
  VenuePaymentSettings,
} from "@/types/domain";

export default async function AdminFinanzasPage() {
  const { membership, venue } = await requireVenueAdminContext({
    requiredAnyPermission: ["sales.view", "reports.view"],
  });

  const isOwner = membership.role === "owner";
  const admin = createSupabaseAdminClient();
  const [
    { data: settings },
    { data: requestsData },
    { data: globalSettings },
    { data: ledgerData },
    { data: payoutsData },
  ] = await Promise.all([
    admin
      .from("venue_payment_settings")
      .select("*")
      .eq("venue_id", venue.id)
      .single<VenuePaymentSettings>(),
    admin
      .from("venue_payment_mode_requests")
      .select("*")
      .eq("venue_id", venue.id)
      .order("created_at", { ascending: false })
      .limit(10),
    admin
      .from("global_settings")
      .select("commercial_whatsapp_number")
      .eq("id", 1)
      .maybeSingle(),
    admin
      .from("venue_ledger_entries")
      .select("*")
      .eq("venue_id", venue.id)
      .order("created_at", { ascending: false })
      .limit(2000),
    admin
      .from("venue_payouts")
      .select("*")
      .eq("venue_id", venue.id)
      .order("transferred_at", { ascending: false })
      .limit(50),
  ]);

  const ledgerEntries = ((ledgerData ?? []) as DbVenueLedgerEntryRow[]).map(
    mapLedgerRowToDto,
  );
  const payouts = ((payoutsData ?? []) as DbVenuePayoutRow[]).map(
    mapPayoutRowToDto,
  );
  const summary = summarizeVenueFinance(ledgerEntries, payouts);

  const { whatsappCommercialNumber } = getPublicEnv();
  const configuredWhatsapp =
    (globalSettings?.commercial_whatsapp_number as string | null) ??
    whatsappCommercialNumber;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-white">
            Finanzas y Liquidaciones — {venue.name}
          </h1>
          <p className="text-sm text-zinc-300">
            Ventas brutas, aranceles y cargos reales de Mercado Pago, neto del
            boliche, liquidaciones y configuración de modalidad.
          </p>
        </div>
        {isOwner && (
          <WhatsAppSupportButton
            configuredNumber={configuredWhatsapp}
            venueName={venue.name}
            venueCode={venue.venue_code}
          />
        )}
      </div>

      <VenueFinanceDashboard
        venueName={venue.name}
        summary={summary}
        entries={ledgerEntries.slice(0, 200)}
        payouts={payouts}
      />

      {settings && (
        <div className="space-y-3 border-t border-white/10 pt-6">
          <h2 className="text-lg font-bold text-white">
            Modalidades de Cobro Habilitadas
          </h2>
          <PaymentModePanel
            venueId={venue.id}
            isOwner={isOwner}
            settings={settings}
            recentRequests={(requestsData ?? []) as VenuePaymentModeRequest[]}
          />
        </div>
      )}
    </div>
  );
}
