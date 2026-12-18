import type { SupabaseClient } from "@supabase/supabase-js";
import { parsePostGisPoint } from "@/lib/geo/format";

export interface NearbyVenueItem {
  id: string;
  name: string;
  slug: string;
  venue_code: string;
  description: string | null;
  logo_url: string | null;
  cover_url: string | null;
  address: string | null;
  city: string | null;
  distance_meters: number | null;
  lat: number | null;
  lng: number | null;
}

/**
 * Consulta boliches cercanos con PostGIS y adjunta coordenadas lat/lng
 * para habilitar la vista dual de listado y mapa interactivo.
 */
export async function queryNearbyVenuesWithCoords(
  supabase: SupabaseClient,
  params: {
    lat: number | null;
    lng: number | null;
    radiusMeters: number;
    search: string | null;
    onlyWithinRadius: boolean;
  },
): Promise<{ venues: NearbyVenueItem[]; error: string | null }> {
  const { data, error } = await supabase.rpc("search_nearby_venues", {
    p_lat: params.lat,
    p_lng: params.lng,
    p_radius_meters: params.radiusMeters,
    p_search: params.search,
    p_only_within_radius: params.onlyWithinRadius,
  });

  if (error) {
    return { venues: [], error: error.message };
  }

  const baseRows = (data ?? []) as Omit<NearbyVenueItem, "lat" | "lng">[];
  if (baseRows.length === 0) {
    return { venues: [], error: null };
  }

  const ids = baseRows.map((v) => v.id);
  const { data: locRows } = await supabase
    .from("venues")
    .select("id, location")
    .in("id", ids);

  const coordsById = new Map<string, { lat: number; lng: number }>();
  for (const row of locRows ?? []) {
    const parsed = parsePostGisPoint(row.location);
    if (parsed) {
      coordsById.set(row.id as string, parsed);
    }
  }

  const venues: NearbyVenueItem[] = baseRows.map((v) => {
    const pt = coordsById.get(v.id);
    return {
      ...v,
      lat: pt?.lat ?? null,
      lng: pt?.lng ?? null,
    };
  });

  return { venues, error: null };
}
