import { ExploreVenuesClient } from "@/components/client/ExploreVenuesClient";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAuthenticatedActor } from "@/modules/auth/server";
import { syncRecentPendingBuyerOrders } from "@/modules/payments/confirm-order";
import {
  queryNearbyVenuesWithCoords,
  type NearbyVenueItem,
} from "@/modules/venues/nearby";

export default async function ClientExplorePage() {
  let initialVenues: NearbyVenueItem[] = [];
  const supabase = await createSupabaseServerClient();

  const [actor, venuesRes] = await Promise.all([
    getAuthenticatedActor(),
    supabase
      ? queryNearbyVenuesWithCoords(supabase, {
          lat: null,
          lng: null,
          radiusMeters: 50000,
          search: null,
          onlyWithinRadius: false,
        })
      : Promise.resolve({ venues: [], error: null }),
  ]);

  initialVenues = venuesRes.venues;

  if (actor) {
    await syncRecentPendingBuyerOrders(actor.profile.id);
  }

  return <ExploreVenuesClient initialVenues={initialVenues} />;
}
