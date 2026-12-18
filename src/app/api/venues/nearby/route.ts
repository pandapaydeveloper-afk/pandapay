import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const latParam = searchParams.get("lat");
  const lngParam = searchParams.get("lng");
  const radiusParam = searchParams.get("radius");
  const q = searchParams.get("q");
  const onlyWithinRadius = searchParams.get("onlyNearby") === "true";

  const lat = latParam !== null ? Number(latParam) : null;
  const lng = lngParam !== null ? Number(lngParam) : null;
  const radius = radiusParam !== null ? Number(radiusParam) : 50000;

  const hasCoords =
    lat !== null &&
    lng !== null &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180;

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ venues: [] });
  }

  const { data, error } = await supabase.rpc("search_nearby_venues", {
    p_lat: hasCoords ? lat : null,
    p_lng: hasCoords ? lng : null,
    p_radius_meters: Number.isFinite(radius) ? Math.round(radius) : 50000,
    p_search: q?.trim() || null,
    p_only_within_radius: hasCoords ? onlyWithinRadius : false,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ venues: data ?? [] });
}
