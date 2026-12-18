"use client";

import { useEffect, useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { VENUE_SOCIAL_LABELS, sanitizeHttpUrl } from "@/modules/venues/contracts";
import { WEEKDAY_LABELS_ES, formatTimeShort } from "@/modules/venues/schedules";
import type { VenueSocialLinks } from "@/types/domain";

export interface PublicVenueScheduleItem {
  id: string;
  day_of_week: number;
  open_time: string;
  close_time: string;
  closes_next_day: boolean;
  label: string | null;
}

export interface PublicVenueProfile {
  id: string;
  name: string;
  city: string | null;
  address: string | null;
  description: string | null;
  logo_url: string | null;
  cover_url: string | null;
  gallery_urls: string[];
  promo_video_url: string | null;
  social_links: VenueSocialLinks;
  carousel_autoplay?: boolean;
  carousel_interval_seconds?: number;
  sync_sales_with_schedule?: boolean;
  isOpenNow?: boolean;
  schedules?: PublicVenueScheduleItem[];
}

export function VenueLogoAvatar({
  logoUrl,
  venueName,
  size = "md",
}: {
  logoUrl: string | null;
  venueName: string;
  size?: "sm" | "md" | "lg";
}) {
  const sizeClass =
    size === "sm"
      ? "h-7 w-7 rounded-lg"
      : size === "lg"
        ? "h-16 w-16 sm:h-20 sm:w-20 rounded-2xl"
        : "h-10 w-10 rounded-xl";

  if (logoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={logoUrl}
        alt={`Logo de ${venueName}`}
        className={`${sizeClass} shrink-0 border border-white/25 bg-[#0B0A10]/80 object-cover shadow-[0_0_20px_rgba(124,58,237,0.35)]`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} flex shrink-0 items-center justify-center border border-[#FF6B2B]/40 bg-gradient-to-br from-[#FF6B2B]/30 to-[#7C3AED]/40 text-xs font-extrabold text-white shadow-[0_0_18px_rgba(124,58,237,0.3)]`}
      aria-label={`Logo de ${venueName}`}
    >
      {venueName.slice(0, 2).toUpperCase()}
    </div>
  );
}

export function VenueBrandChip({
  logoUrl,
  venueName,
  sectionLabel,
}: {
  logoUrl: string | null;
  venueName: string;
  sectionLabel: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2">
      <div className="flex min-w-0 items-center gap-2.5">
        <VenueLogoAvatar logoUrl={logoUrl} venueName={venueName} size="sm" />
        <div className="min-w-0">
          <p className="truncate text-xs font-bold text-white">{venueName}</p>
          <p className="truncate text-[11px] text-zinc-400">{sectionLabel}</p>
        </div>
      </div>
      <span className="shrink-0 rounded-full border border-[#A855F7]/30 bg-[#7C3AED]/20 px-2.5 py-0.5 text-[10px] font-semibold text-violet-200">
        Oficial
      </span>
    </div>
  );
}

export function VenueProfileBanner({
  venue,
}: {
  venue: PublicVenueProfile;
}) {
  const [activeSlide, setActiveSlide] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const gallery = venue.gallery_urls.filter((u) => Boolean(sanitizeHttpUrl(u)));
  const videoUrl = sanitizeHttpUrl(venue.promo_video_url);
  const autoplay = venue.carousel_autoplay ?? true;
  const intervalSeconds = Math.min(
    Math.max(venue.carousel_interval_seconds ?? 4, 1),
    30,
  );
  const schedules = venue.schedules ?? [];

  useEffect(() => {
    if (
      !autoplay ||
      carouselPaused ||
      lightboxIndex !== null ||
      gallery.length <= 1
    ) {
      return;
    }
    const id = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % gallery.length);
    }, intervalSeconds * 1000);
    return () => window.clearInterval(id);
  }, [autoplay, carouselPaused, lightboxIndex, gallery.length, intervalSeconds]);

  const currentSlide = gallery.length > 0 ? activeSlide % gallery.length : 0;

  const socialEntries = (
    Object.keys(VENUE_SOCIAL_LABELS) as Array<keyof VenueSocialLinks>
  )
    .map((key) => {
      const safe = sanitizeHttpUrl(venue.social_links?.[key]);
      return safe ? { key, label: VENUE_SOCIAL_LABELS[key], href: safe } : null;
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  return (
    <div className="space-y-4">
      {/* Hero con portada y logo destacado */}
      <GlassCard className="overflow-hidden p-0">
        <div className="relative h-48 w-full bg-gradient-to-tr from-[#12101B] via-[#7C3AED]/30 to-[#FF6B2B]/30 sm:h-56">
          {venue.cover_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={venue.cover_url}
              alt={venue.name}
              className="h-full w-full object-cover opacity-85"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0A10] via-[#0B0A10]/45 to-transparent" />

          <div className="absolute right-4 bottom-4 left-4 flex items-end gap-3.5">
            <VenueLogoAvatar
              logoUrl={venue.logo_url}
              venueName={venue.name}
              size="lg"
            />
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-2xl font-extrabold text-white sm:text-3xl">
                {venue.name}
              </h1>
              <p className="truncate text-xs text-zinc-300">
                {[venue.city, venue.address].filter(Boolean).join(" • ") ||
                  "Perfil oficial en PandaPay"}
              </p>
              {(gallery.length > 0 || videoUrl || schedules.length > 0) && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {schedules.length > 0 && (
                    <StatusBadge
                      label={
                        venue.isOpenNow ? "Abierto ahora" : "Fuera de horario"
                      }
                      tone={venue.isOpenNow ? "success" : "neutral"}
                    />
                  )}
                  {gallery.length > 0 && (
                    <span className="glass-pill rounded-full px-2.5 py-0.5 text-[10px] font-semibold text-zinc-200">
                      {gallery.length} foto{gallery.length === 1 ? "" : "s"}
                    </span>
                  )}
                  {videoUrl && (
                    <span className="glass-pill rounded-full px-2.5 py-0.5 text-[10px] font-semibold text-[#FF8A3D]">
                      Video presentación
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </GlassCard>

      {/* Descripción completa, horarios fijos y redes sociales */}
      {(venue.description || socialEntries.length > 0 || schedules.length > 0) && (
        <GlassCard accent="violet" className="space-y-3">
          <div className="flex items-center gap-2.5">
            <VenueLogoAvatar
              logoUrl={venue.logo_url}
              venueName={venue.name}
              size="sm"
            />
            <h2 className="text-sm font-bold text-white">
              Sobre {venue.name}
            </h2>
          </div>

          {venue.description && (
            <p className="whitespace-pre-line text-sm leading-relaxed text-zinc-200">
              {venue.description}
            </p>
          )}

          {schedules.length > 0 && (
            <div className="space-y-1.5 rounded-xl border border-white/10 bg-black/25 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                Horarios fijos de apertura
              </p>
              <div className="flex flex-wrap gap-2">
                {schedules.map((s) => (
                  <span
                    key={s.id}
                    className="glass-pill rounded-lg px-2.5 py-1 text-[11px] text-zinc-200"
                  >
                    <strong className="text-white">
                      {WEEKDAY_LABELS_ES[s.day_of_week]}
                    </strong>{" "}
                    {formatTimeShort(s.open_time)}–{formatTimeShort(s.close_time)}
                  </span>
                ))}
              </div>
            </div>
          )}

          {socialEntries.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {socialEntries.map((item) => (
                <a
                  key={item.key}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white transition hover:border-[#FF6B2B]/60 hover:bg-[#FF6B2B]/15"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[#FF8A3D]" />
                  {item.label}
                </a>
              ))}
            </div>
          )}
        </GlassCard>
      )}

      {/* Carrusel dinámico de fotos + video de presentación */}
      {(videoUrl || gallery.length > 0) && (
        <GlassCard className="space-y-3">
          <VenueBrandChip
            logoUrl={venue.logo_url}
            venueName={venue.name}
            sectionLabel="Galería multimedia del local"
          />

          {videoUrl && (
            <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-black">
              <video
                src={videoUrl}
                controls
                playsInline
                preload="metadata"
                poster={venue.cover_url ?? undefined}
                className="max-h-72 w-full object-cover"
              />
              {venue.logo_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={venue.logo_url}
                  alt={venue.name}
                  className="pointer-events-none absolute top-3 right-3 h-8 w-8 rounded-lg border border-white/30 bg-black/60 object-cover opacity-90"
                />
              )}
            </div>
          )}

          {gallery.length > 0 && (
            <div
              className="space-y-2.5"
              onMouseEnter={() => setCarouselPaused(true)}
              onMouseLeave={() => setCarouselPaused(false)}
            >
              <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-black">
                <button
                  type="button"
                  onClick={() => setLightboxIndex(currentSlide)}
                  className="block w-full cursor-pointer"
                  aria-label={`Ampliar foto ${currentSlide + 1} de ${venue.name}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={gallery[currentSlide]}
                    alt={`${venue.name} foto ${currentSlide + 1}`}
                    className="h-56 w-full object-cover transition duration-500 sm:h-64"
                  />
                </button>

                {gallery.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveSlide(
                          (prev) => (prev - 1 + gallery.length) % gallery.length,
                        )
                      }
                      aria-label="Foto anterior"
                      className="absolute top-1/2 left-2.5 -translate-y-1/2 cursor-pointer rounded-full border border-white/20 bg-black/65 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-sm hover:bg-black/85"
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveSlide((prev) => (prev + 1) % gallery.length)
                      }
                      aria-label="Siguiente foto"
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-full border border-white/20 bg-black/65 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-sm hover:bg-black/85"
                    >
                      →
                    </button>
                  </>
                )}

                <span className="pointer-events-none absolute right-2.5 bottom-2.5 rounded-full border border-white/20 bg-black/70 px-2.5 py-0.5 font-mono text-[10px] text-white">
                  {currentSlide + 1}/{gallery.length} • Tocar para ampliar
                </span>
              </div>

              {gallery.length > 1 && (
                <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                  {gallery.map((photoUrl, idx) => (
                    <button
                      key={photoUrl}
                      type="button"
                      onClick={() => {
                        setActiveSlide(idx);
                        setLightboxIndex(idx);
                      }}
                      className={`relative h-12 w-16 shrink-0 cursor-pointer overflow-hidden rounded-lg border transition ${
                        idx === currentSlide
                          ? "border-[#FF6B2B] ring-1 ring-[#FF6B2B]"
                          : "border-white/15 opacity-70 hover:opacity-100"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photoUrl}
                        alt={`${venue.name} miniatura ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </GlassCard>
      )}

      {/* Lightbox pantalla completa */}
      {lightboxIndex !== null && gallery[lightboxIndex] && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-md"
          onClick={() => setLightboxIndex(null)}
        >
          <div
            className="relative w-full max-w-2xl space-y-3 rounded-3xl border border-white/15 bg-[#12101B]/95 p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2">
                <VenueLogoAvatar
                  logoUrl={venue.logo_url}
                  venueName={venue.name}
                  size="sm"
                />
                <span className="text-xs font-semibold text-white">
                  {venue.name} • {lightboxIndex + 1}/{gallery.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                className="cursor-pointer rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-zinc-200 hover:bg-white/20"
              >
                Cerrar
              </button>
            </div>

            <div className="relative overflow-hidden rounded-2xl bg-black">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={gallery[lightboxIndex]}
                alt={`${venue.name} foto ampliada ${lightboxIndex + 1}`}
                className="max-h-[75vh] w-full object-contain"
              />
              {venue.logo_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={venue.logo_url}
                  alt=""
                  className="pointer-events-none absolute right-3 bottom-3 h-9 w-9 rounded-lg border border-white/30 bg-black/65 object-cover"
                />
              )}
            </div>

            {gallery.length > 1 && (
              <div className="flex justify-between">
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex((prev) =>
                      prev === null
                        ? 0
                        : (prev - 1 + gallery.length) % gallery.length,
                    )
                  }
                  className="glass-pill cursor-pointer rounded-xl px-4 py-1.5 text-xs font-semibold text-white"
                >
                  ← Anterior
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex((prev) =>
                      prev === null ? 0 : (prev + 1) % gallery.length,
                    )
                  }
                  className="glass-pill cursor-pointer rounded-xl px-4 py-1.5 text-xs font-semibold text-white"
                >
                  Siguiente →
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
