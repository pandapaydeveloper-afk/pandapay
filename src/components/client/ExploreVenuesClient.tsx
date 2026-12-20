"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { VenuesMapView } from "@/components/client/VenuesMapView";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatDistanceMeters } from "@/lib/geo/format";
import type { NearbyVenueItem } from "@/modules/venues/nearby";

export type { NearbyVenueItem };

function getPositionWithFallback(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("UNSUPPORTED"));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      resolve,
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(err);
          return;
        }
        // Fallback rápido por Wi-Fi/red cuando GPS preciso demora en interiores o escritorio
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          timeout: 12000,
          maximumAge: 300000,
        });
      },
      { enableHighAccuracy: true, timeout: 5000, maximumAge: 60000 },
    );
  });
}

export function ExploreVenuesClient({
  initialVenues,
}: {
  initialVenues: NearbyVenueItem[];
}) {
  const [venues, setVenues] = useState<NearbyVenueItem[]>(initialVenues);
  const [viewMode, setViewMode] = useState<"list" | "map">("list");
  const [search, setSearch] = useState("");
  const [onlyNearby, setOnlyNearby] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [geoMsg, setGeoMsg] = useState<string | null>(null);

  const fetchVenues = useCallback(
    async (params: {
      q: string;
      lat?: number;
      lng?: number;
      nearbyOnly: boolean;
    }) => {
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
    },
    [],
  );

  // Si el usuario ya otorgó permiso antes, cargar ubicación en silencio para pines/mapa
  useEffect(() => {
    if (
      typeof navigator === "undefined" ||
      !navigator.permissions?.query ||
      !navigator.geolocation
    ) {
      return;
    }
    let cancelled = false;
    void navigator.permissions
      .query({ name: "geolocation" })
      .then((status) => {
        if (status.state === "granted" && !cancelled) {
          void getPositionWithFallback()
            .then((pos) => {
              if (!cancelled) {
                setCoords({
                  lat: pos.coords.latitude,
                  lng: pos.coords.longitude,
                });
              }
            })
            .catch(() => undefined);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const didInitialMountRef = useRef(false);

  useEffect(() => {
    if (!didInitialMountRef.current) {
      didInitialMountRef.current = true;
      return;
    }

    const timer = setTimeout(() => {
      void fetchVenues({
        q: search,
        lat: coords?.lat,
        lng: coords?.lng,
        nearbyOnly: onlyNearby,
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [search, coords, onlyNearby, fetchVenues]);

  async function requestGeolocation(activateRadiusFilter = false) {
    setGeoMsg(null);
    try {
      const pos = await getPositionWithFallback();
      setCoords({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
      });
      if (activateRadiusFilter) {
        setOnlyNearby(true);
      }
      setGeoMsg("Mostrando boliches ordenados por cercanía.");
    } catch (err) {
      setOnlyNearby(false);
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? Number((err as { code?: number }).code)
          : 0;
      if (code === 1) {
        setGeoMsg(
          "Habilitá el permiso de ubicación en el navegador para centrar el mapa en vos.",
        );
      } else {
        setGeoMsg(
          "No pudimos detectar tu ubicación ahora; podés explorar todos los boliches en el mapa.",
        );
      }
    }
  }

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        {/* Vista dual: Boliches / Mapa */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-white/10 bg-white/5 p-1.5">
          <button
            type="button"
            onClick={() => setViewMode("list")}
            className={`cursor-pointer rounded-xl py-2 text-sm font-bold transition ${
              viewMode === "list"
                ? "bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] text-white shadow-lg"
                : "text-zinc-300 hover:text-white"
            }`}
          >
            Boliches
          </button>
          <button
            type="button"
            onClick={() => setViewMode("map")}
            className={`cursor-pointer rounded-xl py-2 text-sm font-bold transition ${
              viewMode === "map"
                ? "bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] text-white shadow-lg"
                : "text-zinc-300 hover:text-white"
            }`}
          >
            Mapa
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-bold text-white">Explorar boliches</h1>
          <button
            type="button"
            onClick={() => void requestGeolocation(false)}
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
              if (coords) {
                setOnlyNearby(true);
              } else {
                void requestGeolocation(true);
              }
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
            onClick={() => {
              setOnlyNearby(false);
              setGeoMsg(null);
            }}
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
      ) : viewMode === "map" ? (
        <VenuesMapView venues={venues} userCoords={coords} />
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
                      <div className="flex items-center gap-3">
                        {v.logo_url && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={v.logo_url}
                            alt={`Logo ${v.name}`}
                            className="h-10 w-10 shrink-0 rounded-xl border border-white/25 bg-black/40 object-cover shadow-md"
                          />
                        )}
                        <div>
                          <h2 className="text-lg font-extrabold text-white">
                            {v.name}
                          </h2>
                          <p className="text-xs text-zinc-300">
                            {[v.city, v.description]
                              .filter(Boolean)
                              .join(" • ") ||
                              v.address ||
                              "Entradas y consumiciones"}
                          </p>
                        </div>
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
