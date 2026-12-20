import { ExploreVenuesClient } from "@/components/client/ExploreVenuesClient";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  queryNearbyVenuesWithCoords,
  type NearbyVenueItem,
} from "@/modules/venues/nearby";

export default async function ClientExplorePage() {
  let initialVenues: NearbyVenueItem[] = [];
  const supabase = await createSupabaseServerClient();

  if (supabase) {
    const venuesRes = await queryNearbyVenuesWithCoords(supabase, {
      lat: null,
      lng: null,
      radiusMeters: 50000,
      search: null,
      onlyWithinRadius: false,
    });
    initialVenues = venuesRes.venues;
  }

  return <ExploreVenuesClient initialVenues={initialVenues} />;
}
