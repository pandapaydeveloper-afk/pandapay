import { VenueProfileForm } from "@/components/admin/VenueProfileForm";
import { parsePostGisPoint } from "@/lib/geo/format";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireVenueAdminContext } from "@/modules/auth/server";

export default async function AdminBolichePage() {
  const { venue } = await requireVenueAdminContext({ requireOwner: true });

  const admin = createSupabaseAdminClient();
  const { data: locRow } = await admin
    .from("venues")
    .select("location")
    .eq("id", venue.id)
    .maybeSingle();

  const parsedCoords = parsePostGisPoint(locRow?.location);

  return (
    <VenueProfileForm
      venue={venue}
      initialLat={parsedCoords?.lat ?? null}
      initialLng={parsedCoords?.lng ?? null}
    />
  );
}
