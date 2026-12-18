import {
  ExploreVenuesClient,
  type NearbyVenueItem,
} from "@/components/client/ExploreVenuesClient";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function ClientExplorePage() {
  let initialVenues: NearbyVenueItem[] = [];
  const supabase = await createSupabaseServerClient();

  if (supabase) {
    const { data } = await supabase.rpc("search_nearby_venues", {
      p_lat: null,
      p_lng: null,
      p_radius_meters: 50000,
      p_search: null,
      p_only_within_radius: false,
    });
    initialVenues = (data ?? []) as NearbyVenueItem[];
  }

  return <ExploreVenuesClient initialVenues={initialVenues} />;
}
