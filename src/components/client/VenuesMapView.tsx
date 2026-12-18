"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatDistanceMeters } from "@/lib/geo/format";
import type { NearbyVenueItem } from "@/modules/venues/nearby";

const TILE_SIZE = 256;
const DEFAULT_CENTER = { lat: -34.6037, lng: -58.3816 };

function projectLatLng(lat: number, lng: number, zoom: number) {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const sinLat = Math.sin((clampedLat * Math.PI) / 180);
  const x = ((lng + 180) / 360) * scale;
  const y =
    (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function unprojectWorld(x: number, y: number, zoom: number) {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return {
    lat: Math.max(-85, Math.min(85, lat)),
    lng: ((((lng + 180) % 360) + 360) % 360) - 180,
  };
}

function VenueLogoThumb({
  venue,
  sizeClass,
}: {
  venue: Pick<NearbyVenueItem, "name" | "logo_url" | "cover_url">;
  sizeClass: string;
}) {
  const src = venue.logo_url || venue.cover_url;
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={`Logo ${venue.name}`}
        className={`${sizeClass} shrink-0 border border-white/25 object-cover`}
      />
    );
  }
  return (
    <span
      className={`${sizeClass} flex shrink-0 items-center justify-center border border-white/20 bg-gradient-to-br from-[#FF6B2B] to-[#7C3AED] font-black text-white uppercase`}
    >
      {venue.name.slice(0, 1)}
    </span>
  );
}

export function VenuesMapView({
  venues,
  userCoords,
}: {
  venues: NearbyVenueItem[];
  userCoords: { lat: number; lng: number } | null;
}) {
  const geocodedVenues = useMemo(
    () =>
      venues.filter(
        (v): v is NearbyVenueItem & { lat: number; lng: number } =>
          typeof v.lat === "number" && typeof v.lng === "number",
      ),
    [venues],
  );
  const unlocatedVenues = useMemo(
    () =>
      venues.filter(
        (v) => typeof v.lat !== "number" || typeof v.lng !== "number",
      ),
    [venues],
  );

  const initialCenter = useMemo(() => {
    if (userCoords) return userCoords;
    if (geocodedVenues[0]) {
      return { lat: geocodedVenues[0].lat, lng: geocodedVenues[0].lng };
    }
    return DEFAULT_CENTER;
  }, [userCoords, geocodedVenues]);

  const [center, setCenter] = useState(initialCenter);
  const [zoom, setZoom] = useState(14);
  const [selectedId, setSelectedId] = useState<string | null>(
    () => geocodedVenues[0]?.id ?? null,
  );
  const [viewport, setViewport] = useState({ width: 480, height: 380 });
  const [fallbackTiles, setFallbackTiles] = useState<Record<string, boolean>>(
    {},
  );
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hasPannedRef = useRef(false);
  const prevUserCoordsKeyRef = useRef<string | null>(null);
  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });

  // Centrar automáticamente solo cuando llega GPS nuevo o mientras el usuario no movió el mapa
  useEffect(() => {
    const nextUserKey = userCoords
      ? `${userCoords.lat.toFixed(5)},${userCoords.lng.toFixed(5)}`
      : null;

    if (nextUserKey && nextUserKey !== prevUserCoordsKeyRef.current) {
      prevUserCoordsKeyRef.current = nextUserKey;
      hasPannedRef.current = false;
      setCenter(userCoords!);
      return;
    }

    if (!hasPannedRef.current && geocodedVenues[0]) {
      setCenter({ lat: geocodedVenues[0].lat, lng: geocodedVenues[0].lng });
    }
  }, [userCoords, geocodedVenues]);

  useEffect(() => {
    if (
      geocodedVenues.length > 0 &&
      !geocodedVenues.some((v) => v.id === selectedId)
    ) {
      setSelectedId(geocodedVenues[0]!.id);
    }
  }, [geocodedVenues, selectedId]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setViewport({ width: rect.width, height: rect.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const centerWorld = projectLatLng(center.lat, center.lng, zoom);
  const leftWorld = centerWorld.x - viewport.width / 2;
  const topWorld = centerWorld.y - viewport.height / 2;

  const numTiles = 1 << zoom;
  const txMin = Math.floor(leftWorld / TILE_SIZE);
  const txMax = Math.floor((leftWorld + viewport.width) / TILE_SIZE);
  const tyMin = Math.max(0, Math.floor(topWorld / TILE_SIZE));
  const tyMax = Math.min(
    numTiles - 1,
    Math.floor((topWorld + viewport.height) / TILE_SIZE),
  );

  const tiles: {
    key: string;
    osmUrl: string;
    esriUrl: string;
    left: number;
    top: number;
  }[] = [];
  for (let tx = txMin; tx <= txMax; tx += 1) {
    const wrappedX = ((tx % numTiles) + numTiles) % numTiles;
    for (let ty = tyMin; ty <= tyMax; ty += 1) {
      tiles.push({
        key: `${zoom}-${tx}-${ty}`,
        osmUrl: `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${ty}.png`,
        esriUrl: `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/${zoom}/${ty}/${wrappedX}`,
        left: tx * TILE_SIZE - leftWorld,
        top: ty * TILE_SIZE - topWorld,
      });
    }
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("button, a")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
      hasPannedRef.current = true;
    }
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
    const cw = projectLatLng(center.lat, center.lng, zoom);
    setCenter(unprojectWorld(cw.x - dx, cw.y - dy, zoom));
  }

  function handlePointerUp() {
    dragRef.current.active = false;
  }

  const selectedVenue =
    geocodedVenues.find((v) => v.id === selectedId) ?? null;

  return (
    <div className="space-y-4">
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative h-[400px] w-full cursor-grab touch-none overflow-hidden rounded-3xl border border-white/15 bg-[#0B0A10] shadow-2xl active:cursor-grabbing"
      >
        {/* Grilla nocturna de respaldo */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(168,85,247,0.12)_1px,transparent_1px)] [background-size:24px_24px]"
        />

        {/* Tiles de calles OpenStreetMap en modo oscuro con respaldo Esri Dark Gray */}
        {tiles.map((tile) => {
          const useEsri = Boolean(fallbackTiles[tile.key]);
          return (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={tile.key}
              src={useEsri ? tile.esriUrl : tile.osmUrl}
              alt=""
              draggable={false}
              onError={() => {
                if (!useEsri) {
                  setFallbackTiles((prev) => ({ ...prev, [tile.key]: true }));
                }
              }}
              className={`pointer-events-none absolute h-[256px] w-[256px] max-w-none select-none ${
                useEsri
                  ? ""
                  : "brightness-[0.86] contrast-[1.08] saturate-[0.85] hue-rotate-180 invert"
              }`}
              style={{ left: tile.left, top: tile.top }}
            />
          );
        })}

        {/* Marcador de ubicación del usuario */}
        {userCoords &&
          (() => {
            const pt = projectLatLng(userCoords.lat, userCoords.lng, zoom);
            const px = pt.x - leftWorld;
            const py = pt.y - topWorld;
            return (
              <div
                aria-label="Tu ubicación"
                className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2"
                style={{ left: px, top: py }}
              >
                <span className="absolute -inset-2 animate-ping rounded-full bg-[#A855F7]/50" />
                <span className="relative block h-3.5 w-3.5 rounded-full border-2 border-white bg-[#7C3AED] shadow-lg" />
              </div>
            );
          })()}

        {/* Pines de boliches */}
        {geocodedVenues.map((v) => {
          const pt = projectLatLng(v.lat, v.lng, zoom);
          const px = pt.x - leftWorld;
          const py = pt.y - topWorld;
          const isSelected = v.id === selectedVenue?.id;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => {
                hasPannedRef.current = true;
                setSelectedId(v.id);
                setCenter({ lat: v.lat, lng: v.lng });
              }}
              className={`absolute z-20 -translate-x-1/2 -translate-y-full cursor-pointer transition-transform ${
                isSelected ? "z-30 scale-110" : "hover:scale-105"
              }`}
              style={{ left: px, top: py }}
            >
              <div
                className={`flex items-center gap-1.5 rounded-full border py-1 pr-2.5 pl-1.5 text-[11px] font-extrabold shadow-xl backdrop-blur-md ${
                  isSelected
                    ? "border-white/70 bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] text-white"
                    : "border-[#FF8A3D]/60 bg-[#12101B]/90 text-white"
                }`}
              >
                <VenueLogoThumb
                  venue={v}
                  sizeClass="h-5 w-5 rounded-full text-[9px]"
                />
                <span className="max-w-[120px] truncate">{v.name}</span>
              </div>
              <div className="mx-auto h-2 w-0.5 bg-[#FF8A3D]" />
            </button>
          );
        })}

        {/* Controles de zoom y centrado */}
        <div className="absolute top-3 right-3 z-30 flex flex-col gap-1.5">
          <button
            type="button"
            aria-label="Acercar mapa"
            onClick={() => setZoom((z) => Math.min(17, z + 1))}
            className="glass-pill flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-sm font-bold text-white hover:bg-white/15"
          >
            +
          </button>
          <button
            type="button"
            aria-label="Alejar mapa"
            onClick={() => setZoom((z) => Math.max(10, z - 1))}
            className="glass-pill flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-sm font-bold text-white hover:bg-white/15"
          >
            −
          </button>
          <button
            type="button"
            aria-label="Centrar mapa"
            onClick={() => {
              hasPannedRef.current = false;
              setCenter(initialCenter);
              setZoom(14);
            }}
            className="glass-pill cursor-pointer rounded-xl px-2 py-1 text-[10px] font-semibold text-[#FF8A3D] hover:bg-white/15"
          >
            Centrar
          </button>
        </div>

        {/* Tarjeta inferior del boliche seleccionado */}
        {selectedVenue ? (
          <div className="absolute right-3 bottom-3 left-3 z-30">
            <GlassCard className="flex items-center justify-between gap-3 bg-[#12101B]/90 p-3 backdrop-blur-xl">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <VenueLogoThumb
                  venue={selectedVenue}
                  sizeClass="h-11 w-11 rounded-xl text-sm"
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-sm font-extrabold text-white">
                      {selectedVenue.name}
                    </p>
                    <StatusBadge label="Activo" tone="success" />
                    {formatDistanceMeters(selectedVenue.distance_meters) && (
                      <StatusBadge
                        label={
                          formatDistanceMeters(selectedVenue.distance_meters)!
                        }
                        tone="orange"
                      />
                    )}
                  </div>
                  <p className="truncate text-xs text-zinc-300">
                    {[selectedVenue.address, selectedVenue.city]
                      .filter(Boolean)
                      .join(" • ") || "Ubicación verificada"}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${selectedVenue.lat},${selectedVenue.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="glass-pill rounded-xl px-2.5 py-2 text-[11px] font-semibold text-zinc-200 hover:bg-white/10"
                >
                  Ruta
                </a>
                <Link
                  href={`/boliche/${selectedVenue.slug}`}
                  className="btn-pandapay-primary rounded-xl px-3 py-2 text-xs font-bold text-white"
                >
                  Entrar →
                </Link>
              </div>
            </GlassCard>
          </div>
        ) : (
          <div className="absolute right-3 bottom-3 left-3 z-30">
            <GlassCard className="p-3 text-center text-xs text-zinc-300">
              Activá las coordenadas del boliche en su panel para verlo en el mapa.
            </GlassCard>
          </div>
        )}
      </div>

      {unlocatedVenues.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-zinc-400">
            Otros locales disponibles ({unlocatedVenues.length})
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {unlocatedVenues.map((v) => (
              <Link key={v.id} href={`/boliche/${v.slug}`}>
                <GlassCard className="flex items-center justify-between gap-2.5 p-3 hover:border-white/25">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <VenueLogoThumb
                      venue={v}
                      sizeClass="h-9 w-9 rounded-xl text-xs"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-white">
                        {v.name}
                      </p>
                      <p className="truncate text-[11px] text-zinc-400">
                        {v.city || v.address || "Ver entradas y consumiciones"}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-[#FF8A3D]">
                    Ver →
                  </span>
                </GlassCard>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
