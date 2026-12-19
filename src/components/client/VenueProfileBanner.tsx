"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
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
  className = "",
}: {
  logoUrl: string | null;
  venueName: string;
  size?: "sm" | "md" | "lg";
  className?: string;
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
        className={`${sizeClass} shrink-0 border border-white/25 bg-[#0B0A10]/80 object-cover shadow-[0_0_20px_rgba(124,58,237,0.35)] ${className}`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} flex shrink-0 items-center justify-center border border-[#FF6B2B]/40 bg-gradient-to-br from-[#FF6B2B]/30 to-[#7C3AED]/40 text-xs font-extrabold text-white shadow-[0_0_18px_rgba(124,58,237,0.3)] ${className}`}
      aria-label={`Logo de ${venueName}`}
    >
      {venueName.slice(0, 2).toUpperCase()}
    </div>
  );
}

function lerp(start: number, end: number, t: number): number {
  return start + (end - start) * t;
}

interface StaticBrandGeometry {
  heroDocTop: number;
  heroLeft: number;
  heroWidth: number;
  viewportWidth: number;
  nameBaseWidth: number;
}

export function VenueProfileBanner({
  venue,
}: {
  venue: PublicVenueProfile;
}) {
  const heroRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLButtonElement | null>(null);
  const logoRef = useRef<HTMLDivElement | null>(null);
  const nameRef = useRef<HTMLHeadingElement | null>(null);
  const metaRef = useRef<HTMLDivElement | null>(null);
  const geomRef = useRef<StaticBrandGeometry | null>(null);
  const currentProgressRef = useRef(0);
  const [readyForGpuLayer, setReadyForGpuLayer] = useState(false);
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
    setReadyForGpuLayer(true);
  }, []);

  useLayoutEffect(() => {
    if (!readyForGpuLayer) return;

    let rafId = 0;

    const applyFrame = (p: number) => {
      const geom = geomRef.current;
      const logoEl = logoRef.current;
      const nameEl = nameRef.current;
      const pillEl = pillRef.current;
      if (!geom || !logoEl || !nameEl || !pillEl) return;

      const scrollY = window.scrollY || window.pageYOffset || 0;
      const liveHeroTop = geom.heroDocTop - scrollY;

      const logoScale = lerp(1, 0.6, p);
      const logoX = lerp(geom.heroLeft + 16, geom.viewportWidth / 2 - 18, p);
      const logoY = lerp(liveHeroTop + 20, 14, p);
      logoEl.style.transform = `translate3d(${logoX.toFixed(2)}px, ${logoY.toFixed(2)}px, 0) scale(${logoScale.toFixed(4)})`;

      const nameScale = lerp(1, 0.5625, p);
      const scaledNameWidth = geom.nameBaseWidth * nameScale;
      const nameX = lerp(
        geom.heroLeft + 90,
        geom.viewportWidth / 2 - scaledNameWidth / 2,
        p,
      );
      const nameY = lerp(liveHeroTop + 34, 53, p);
      nameEl.style.transform = `translate3d(${nameX.toFixed(2)}px, ${nameY.toFixed(2)}px, 0) scale(${nameScale.toFixed(4)})`;

      const pillOpacity = p > 0.18 ? Math.min(1, (p - 0.18) / 0.72) : 0;
      const pillScale = lerp(0.92, 1, p);
      pillEl.style.opacity = pillOpacity.toFixed(3);
      pillEl.style.transform = `translate3d(-50%, 0, 0) scale(${pillScale.toFixed(4)})`;
      pillEl.style.pointerEvents = pillOpacity > 0.35 ? "auto" : "none";

      if (metaRef.current) {
        metaRef.current.style.opacity = Math.max(0, 1 - p * 1.5).toFixed(3);
      }
    };

    const measureGeometry = () => {
      const heroEl = heroRef.current;
      const nameEl = nameRef.current;
      if (!heroEl || !nameEl) return;
      const rect = heroEl.getBoundingClientRect();
      const scrollY = window.scrollY || window.pageYOffset || 0;
      const heroWidth = rect.width;
      const unscaledMax = Math.min(340, Math.max(160, heroWidth - 110));
      nameEl.style.maxWidth = `${unscaledMax}px`;

      geomRef.current = {
        heroDocTop: rect.top + scrollY,
        heroLeft: rect.left,
        heroWidth,
        viewportWidth: window.innerWidth,
        nameBaseWidth: nameEl.offsetWidth,
      };
    };

    const tick = () => {
      rafId = 0;
      const scrollY = window.scrollY || window.pageYOffset || 0;
      const targetP = Math.min(1, Math.max(0, scrollY / 145));
      const curr = currentProgressRef.current;
      const diff = targetP - curr;

      const nextP = Math.abs(diff) < 0.002 ? targetP : curr + diff * 0.24;
      currentProgressRef.current = nextP;
      applyFrame(nextP);

      if (Math.abs(targetP - nextP) >= 0.002) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const scheduleTick = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const handleResize = () => {
      measureGeometry();
      applyFrame(currentProgressRef.current);
      scheduleTick();
    };

    measureGeometry();
    const initialTarget = Math.min(
      1,
      Math.max(0, (window.scrollY || window.pageYOffset || 0) / 145),
    );
    currentProgressRef.current = initialTarget;
    applyFrame(initialTarget);

    let active = true;
    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!active) return;
        measureGeometry();
        applyFrame(currentProgressRef.current);
      });
    }

    window.addEventListener("scroll", scheduleTick, { passive: true });
    window.addEventListener("resize", handleResize, { passive: true });
    return () => {
      active = false;
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", scheduleTick);
      window.removeEventListener("resize", handleResize);
    };
  }, [readyForGpuLayer, venue.name]);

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
      {/* Hero con foto de portada como marca de agua y detalles en pie izquierdo */}
      <GlassCard className="overflow-hidden p-0">
        <div
          ref={heroRef}
          className="relative h-48 w-full bg-gradient-to-tr from-[#12101B] via-[#7C3AED]/25 to-[#FF6B2B]/25 sm:h-56"
        >
          {venue.cover_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={venue.cover_url}
              alt=""
              className="h-full w-full object-cover opacity-55 brightness-90 contrast-105"
            />
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0A10]/95 via-[#0B0A10]/45 to-[#0B0A10]/25" />

          {/* Fallback SSR previo a hidratación (se reemplaza en 0px por la única capa GPU fija) */}
          {!readyForGpuLayer && (
            <div className="absolute top-5 right-4 left-4 flex items-center gap-3.5">
              <VenueLogoAvatar
                logoUrl={venue.logo_url}
                venueName={venue.name}
                className="!h-[60px] !w-[60px] !rounded-2xl"
              />
              <h1 className="truncate text-2xl font-extrabold text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
                {venue.name}
              </h1>
            </div>
          )}

          {/* Ubicación e insignias al pie izquierdo del hero */}
          <div
            ref={metaRef}
            className="absolute right-4 bottom-3.5 left-4 will-change-[opacity]"
          >
            <p className="truncate text-xs text-zinc-200 drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">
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
      </GlassCard>

      {/* Única instancia GPU animada de Logo + Nombre (60/120fps sin re-renders ni reflows) */}
      {readyForGpuLayer && (
        <>
          <button
            ref={pillRef}
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            aria-label={`Subir al inicio de ${venue.name}`}
            className="pointer-events-none fixed top-2 left-1/2 z-30 flex h-[66px] min-w-[144px] max-w-[248px] items-end justify-center rounded-2xl border border-white/15 bg-[#0B0A10]/85 px-5 pb-2 opacity-0 shadow-[0_12px_36px_rgba(0,0,0,0.7)] backdrop-blur-xl will-change-[transform,opacity]"
          >
            <span
              aria-hidden="true"
              className="invisible block max-w-[210px] truncate text-[13px] font-extrabold leading-tight"
            >
              {venue.name}
            </span>
          </button>

          {/* Logo animado único (transformOrigin top-left para scale puro en GPU) */}
          <div
            ref={logoRef}
            className="pointer-events-none fixed top-0 left-0 z-30 h-[60px] w-[60px] origin-top-left overflow-hidden rounded-2xl border border-white/30 bg-[#0B0A10]/85 shadow-[0_4px_22px_rgba(124,58,237,0.45)] will-change-transform"
          >
            {venue.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={venue.logo_url}
                alt={`Logo de ${venue.name}`}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#FF6B2B]/40 to-[#7C3AED]/50 text-xs font-extrabold text-white">
                {venue.name.slice(0, 2).toUpperCase()}
              </div>
            )}
          </div>

          {/* Nombre único (24px -> scale(0.5625) en GPU, sin re-layout de fuentes) */}
          <h1
            ref={nameRef}
            className="pointer-events-none fixed top-0 left-0 z-30 origin-top-left truncate text-[24px] leading-[1.2] font-extrabold text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] will-change-transform"
          >
            {venue.name}
          </h1>
        </>
      )}

      {/* Descripción completa, horarios fijos y redes sociales (sin repetir logo ni nombre) */}
      {(venue.description || socialEntries.length > 0 || schedules.length > 0) && (
        <GlassCard accent="violet" className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wide text-zinc-300">
            Sobre el local
          </h2>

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

      {/* Carrusel dinámico de fotos + video de presentación (sin repetir logo ni nombre) */}
      {(videoUrl || gallery.length > 0) && (
        <GlassCard className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wide text-zinc-300">
            Galería multimedia
          </h2>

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
                  aria-label={`Ampliar foto ${currentSlide + 1}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={gallery[currentSlide]}
                    alt={`Foto ${currentSlide + 1}`}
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
                        alt={`Miniatura ${idx + 1}`}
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
              <span className="text-xs font-semibold text-white">
                Foto {lightboxIndex + 1} de {gallery.length}
              </span>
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
                alt={`Foto ampliada ${lightboxIndex + 1}`}
                className="max-h-[75vh] w-full object-contain"
              />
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
