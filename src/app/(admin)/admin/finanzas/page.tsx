import { PaymentModePanel } from "@/components/admin/PaymentModePanel";
import { WhatsAppSupportButton } from "@/components/admin/WhatsAppSupportButton";
import { getPublicEnv } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireVenueAdminContext } from "@/modules/auth/server";
import type {
  VenuePaymentModeRequest,
  VenuePaymentSettings,
} from "@/types/domain";

export default async function AdminFinanzasPage() {
  const { membership, venue } = await requireVenueAdminContext({
    requireOwner: true,
  });

  const admin = createSupabaseAdminClient();
  const [
    { data: settings },
    { data: requestsData },
    { data: globalSettings },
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
  ]);

  const { whatsappCommercialNumber } = getPublicEnv();
  const configuredWhatsapp =
    (globalSettings?.commercial_whatsapp_number as string | null) ??
    whatsappCommercialNumber;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-white">
            Modalidades de Cobro — {venue.name}
          </h1>
          <p className="text-sm text-zinc-300">
            Consultá las modalidades habilitadas para tu boliche. Todo cambio
            solicitado queda pendiente de aprobación del Superadministrador y
            registrado en auditoría.
          </p>
        </div>
        <WhatsAppSupportButton
          configuredNumber={configuredWhatsapp}
          venueName={venue.name}
          venueCode={venue.venue_code}
        />
      </div>

      {settings && (
        <PaymentModePanel
          venueId={venue.id}
          isOwner={membership.role === "owner"}
          settings={settings}
          recentRequests={(requestsData ?? []) as VenuePaymentModeRequest[]}
        />
      )}
    </div>
  );
}
