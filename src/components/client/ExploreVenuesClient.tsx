"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatDistanceMeters } from "@/lib/geo/format";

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
}

export function ExploreVenuesClient({
  initialVenues,
}: {
  initialVenues: NearbyVenueItem[];
}) {
  const [venues, setVenues] = useState<NearbyVenueItem[]>(initialVenues);
  const [search, setSearch] = useState("");
  const [onlyNearby, setOnlyNearby] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [geoMsg, setGeoMsg] = useState<string | null>(null);

  async function fetchVenues(params: {
    q: string;
    lat?: number;
    lng?: number;
    nearbyOnly: boolean;
  }) {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (params.q.trim()) sp.set("q", params.q.trim());
      if (params.lat !== undefined && params.lng !== undefined) {
        sp.set("lat", String(params.lat));
        sp.set("lng", String(params.lng));
      }
      if (params.nearbyOnly) sp.set("onlyNearby", "true");

      const res = await fetch(`/api/venues/nearby?${sp.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as { venues?: NearbyVenueItem[] };
        setVenues(data.venues ?? []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchVenues({
        q: search,
        lat: coords?.lat,
        lng: coords?.lng,
        nearbyOnly: onlyNearby,
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [search, coords, onlyNearby]);

  function requestGeolocation() {
    setGeoMsg(null);
    if (!navigator.geolocation) {
      setGeoMsg("Tu dispositivo no permite geolocalización.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setOnlyNearby(true);
        setGeoMsg("Mostrando boliches ordenados por cercanía.");
      },
      () => {
        setGeoMsg("No pudimos acceder a tu ubicación. Buscá por nombre o ciudad.");
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-bold text-white">Explorar boliches</h1>
          <button
            type="button"
            onClick={requestGeolocation}
            className="glass-pill cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold text-[#FF8A3D] transition hover:bg-white/10"
          >
            {coords ? "Ubicación activa" : "Usar mi ubicación"}
          </button>
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar boliches, barrios o ciudad..."
          className="w-full rounded-2xl border border-white/15 bg-white/5 px-4 py-3 text-sm text-white placeholder:text-zinc-400 backdrop-blur-md focus:border-[#A855F7] focus:outline-none"
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setOnlyNearby(true);
              if (!coords) requestGeolocation();
            }}
            className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              onlyNearby
                ? "bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] text-white"
                : "glass-pill text-zinc-300"
            }`}
          >
            Cerca tuyo
          </button>
          <button
            type="button"
            onClick={() => setOnlyNearby(false)}
            className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              !onlyNearby
                ? "bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] text-white"
                : "glass-pill text-zinc-300"
            }`}
          >
            Todos los activos
          </button>
        </div>

        {geoMsg && <p className="text-xs text-zinc-300">{geoMsg}</p>}
      </div>

      {loading && (
        <p className="text-xs text-zinc-400">Actualizando boliches cercanos...</p>
      )}

      {venues.length === 0 ? (
        <GlassCard className="text-center">
          <p className="text-sm font-semibold text-white">
            No encontramos boliches con ese filtro
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            Probá quitando la búsqueda o ampliando a todos los establecimientos.
          </p>
        </GlassCard>
      ) : (
        <div className="space-y-4">
          {venues.map((v) => {
            const distLabel = formatDistanceMeters(v.distance_meters);
            return (
              <Link key={v.id} href={`/boliche/${v.slug}`} className="block">
                <GlassCard className="group overflow-hidden p-0 transition hover:border-white/25">
                  <div className="relative h-36 w-full bg-gradient-to-tr from-[#12101B] via-[#7C3AED]/25 to-[#FF6B2B]/25">
                    {v.cover_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={v.cover_url}
                        alt={v.name}
                        className="h-full w-full object-cover opacity-80 transition group-hover:scale-[1.02]"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0B0A10] via-[#0B0A10]/30 to-transparent" />
                    {distLabel && (
                      <div className="absolute top-3 right-3">
                        <StatusBadge label={distLabel} tone="orange" />
                      </div>
                    )}
                    <div className="absolute right-4 bottom-3 left-4 flex items-end justify-between gap-2">
                      <div>
                        <h2 className="text-lg font-extrabold text-white">
                          {v.name}
                        </h2>
                        <p className="text-xs text-zinc-300">
                          {[v.city, v.description].filter(Boolean).join(" • ") ||
                            v.address ||
                            "Entradas y consumiciones"}
                        </p>
                      </div>
                    </div>
                  </div>
                </GlassCard>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
