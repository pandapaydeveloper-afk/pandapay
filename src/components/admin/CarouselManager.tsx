"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { MAX_VENUE_GALLERY_PHOTOS } from "@/modules/venues/contracts";

export function CarouselManager({
  venueId,
  venueName,
  initialPhotos,
  initialAutoplay,
  initialIntervalSeconds,
}: {
  venueId: string;
  venueName: string;
  initialPhotos: string[];
  initialAutoplay: boolean;
  initialIntervalSeconds: number;
}) {
  const router = useRouter();
  const [photos, setPhotos] = useState<string[]>(initialPhotos);
  const [autoplay, setAutoplay] = useState(initialAutoplay);
  const [intervalSeconds, setIntervalSeconds] = useState(
    Math.min(Math.max(initialIntervalSeconds || 4, 1), 30),
  );
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!autoplay || photos.length <= 1 || lightboxIndex !== null) return;
    const timer = window.setInterval(() => {
      setPreviewIndex((prev) => (prev + 1) % photos.length);
    }, intervalSeconds * 1000);
    return () => window.clearInterval(timer);
  }, [autoplay, intervalSeconds, photos.length, lightboxIndex]);

  const safePreviewIndex =
    photos.length > 0 ? previewIndex % photos.length : 0;

  async function uploadPhotos(files: FileList | null) {
    if (!files || files.length === 0) return;
    setErrorMsg(null);
    setFeedback(null);

    const remaining = MAX_VENUE_GALLERY_PHOTOS - photos.length;
    if (remaining <= 0) {
      setErrorMsg(
        `El carrusel admite hasta ${MAX_VENUE_GALLERY_PHOTOS} fotos.`,
      );
      return;
    }

    const selected = Array.from(files).slice(0, remaining);
    setUploading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const added: string[] = [];

      for (const file of selected) {
        const signRes = await fetch("/api/admin/venue/media-upload-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            venueId,
            kind: "gallery",
            contentType: file.type,
            fileSizeBytes: file.size,
          }),
        });
        const signData = (await signRes.json()) as {
          objectPath?: string;
          token?: string;
          publicUrl?: string;
          error?: string;
        };
        if (
          !signRes.ok ||
          !signData.objectPath ||
          !signData.token ||
          !signData.publicUrl
        ) {
          setErrorMsg(signData.error ?? "No se pudo subir una imagen.");
          continue;
        }

        const { error: upErr } = await supabase.storage
          .from("venue-assets")
          .uploadToSignedUrl(signData.objectPath, signData.token, file, {
            contentType: file.type,
          });
        if (upErr) {
          setErrorMsg(`Error subiendo imagen: ${upErr.message}`);
          continue;
        }
        added.push(signData.publicUrl);
      }

      if (added.length > 0) {
        setPhotos((prev) =>
          [...prev, ...added].slice(0, MAX_VENUE_GALLERY_PHOTOS),
        );
        setFeedback(
          `${added.length} imagen(es) cargada(s). Guardá los cambios para publicarlas.`,
        );
      }
    } finally {
      setUploading(false);
    }
  }

  function movePhoto(from: number, to: number) {
    if (
      from === to ||
      from < 0 ||
      to < 0 ||
      from >= photos.length ||
      to >= photos.length
    ) {
      return;
    }
    setPhotos((prev) => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      if (!moved) return prev;
      next.splice(to, 0, moved);
      return next;
    });
    setPreviewIndex(to);
  }

  async function saveCarousel(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    setSaving(true);
    try {
      const res = await fetch("/api/admin/carousel", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          venueId,
          galleryUrls: photos,
          carouselAutoplay: autoplay,
          carouselIntervalSeconds: intervalSeconds,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudo guardar el carrusel.");
        return;
      }
      setFeedback("Carrusel dinámico guardado y publicado en el perfil del boliche.");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <GlassCard accent="violet" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-white">
              Carrusel Dinámico de Fotos — {venueName}
            </h1>
            <p className="text-xs text-zinc-300">
              Subí imágenes JPG, PNG o WebP, ordenalas arrastrando o por posición,
              configurá el autoplay y probá la vista lightbox.
            </p>
          </div>
          <StatusBadge
            label={`${photos.length}/${MAX_VENUE_GALLERY_PHOTOS} fotos`}
            tone="orange"
          />
        </div>

        {errorMsg && (
          <p role="alert" className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
            {errorMsg}
          </p>
        )}
        {feedback && (
          <p className="rounded-xl bg-emerald-500/15 px-3 py-2 text-xs text-emerald-200">
            {feedback}
          </p>
        )}

        <form onSubmit={saveCarousel} className="space-y-4">
          <div className="grid gap-3 rounded-2xl border border-white/10 bg-white/5 p-4 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-white">
              <input
                type="checkbox"
                checked={autoplay}
                onChange={(e) => setAutoplay(e.target.checked)}
                className="h-4 w-4 accent-[#FF6B2B]"
              />
              Autoplay automático activado
            </label>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs text-zinc-300">
                <span>Velocidad de transición</span>
                <span className="font-mono font-bold text-[#FF8A3D]">
                  {intervalSeconds} seg
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={30}
                value={intervalSeconds}
                disabled={!autoplay}
                onChange={(e) => setIntervalSeconds(Number(e.target.value))}
                className="w-full accent-[#FF6B2B] disabled:opacity-40"
              />
            </div>
          </div>

          <div className="space-y-2 rounded-2xl border border-white/10 bg-white/5 p-4">
            <label className="block text-xs font-semibold text-white">
              Subir imágenes al carrusel (JPG, PNG, WebP)
            </label>
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              disabled={uploading || photos.length >= MAX_VENUE_GALLERY_PHOTOS}
              onChange={(e) => {
                void uploadPhotos(e.target.files);
                e.currentTarget.value = "";
              }}
              className="w-full text-xs text-zinc-300 disabled:opacity-50"
            />
            {uploading && (
              <p className="text-xs text-violet-300">Subiendo imágenes...</p>
            )}
          </div>

          {photos.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs text-zinc-400">
                Arrastrá las tarjetas o elegí el número de posición para reordenar:
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
                {photos.map((url, idx) => (
                  <div
                    key={url}
                    draggable
                    onDragStart={() => setDragIndex(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIndex !== null) {
                        movePhoto(dragIndex, idx);
                        setDragIndex(null);
                      }
                    }}
                    className={`cursor-grab overflow-hidden rounded-xl border bg-black/50 transition ${
                      dragIndex === idx
                        ? "border-[#FF6B2B] opacity-70"
                        : "border-white/15 hover:border-white/35"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setLightboxIndex(idx)}
                      className="block w-full cursor-pointer"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={url}
                        alt={`Slide ${idx + 1}`}
                        className="h-28 w-full object-cover"
                      />
                    </button>
                    <div className="flex items-center justify-between gap-1 bg-black/80 px-2 py-1.5 text-[11px]">
                      <select
                        aria-label={`Posición de foto ${idx + 1}`}
                        value={idx}
                        onChange={(e) => movePhoto(idx, Number(e.target.value))}
                        className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-white"
                      >
                        {photos.map((_, pos) => (
                          <option key={pos} value={pos} className="bg-[#12101B]">
                            #{pos + 1}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          setPhotos((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="cursor-pointer rounded bg-rose-500/25 px-2 py-0.5 text-rose-200 hover:bg-rose-500/40"
                      >
                        Quitar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={saving || uploading}
            className="btn-pandapay-primary cursor-pointer rounded-xl px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? "Guardando..." : "Guardar configuración del carrusel"}
          </button>
        </form>
      </GlassCard>

      {photos.length > 0 && (
        <GlassCard className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">
              Vista previa en vivo ({autoplay ? `Autoplay ${intervalSeconds}s` : "Manual"})
            </h2>
            <span className="font-mono text-xs text-zinc-400">
              {safePreviewIndex + 1} / {photos.length}
            </span>
          </div>
          <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-black">
            <button
              type="button"
              onClick={() => setLightboxIndex(safePreviewIndex)}
              className="block w-full cursor-pointer"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photos[safePreviewIndex]}
                alt={`Vista previa ${safePreviewIndex + 1}`}
                className="h-56 w-full object-cover"
              />
            </button>
          </div>
        </GlassCard>
      )}

      {lightboxIndex !== null && photos[lightboxIndex] && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
          onClick={() => setLightboxIndex(null)}
        >
          <div
            className="w-full max-w-2xl space-y-3 rounded-3xl border border-white/15 bg-[#12101B]/95 p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold text-white">
                Foto {lightboxIndex + 1} de {photos.length}
              </span>
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                className="cursor-pointer rounded-full bg-white/10 px-3 py-1 text-xs text-white"
              >
                Cerrar
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photos[lightboxIndex]}
              alt="Vista ampliada"
              className="max-h-[70vh] w-full rounded-2xl bg-black object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
