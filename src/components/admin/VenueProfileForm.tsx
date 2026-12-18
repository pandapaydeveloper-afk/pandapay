"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { MAX_VENUE_GALLERY_PHOTOS } from "@/modules/venues/contracts";
import type { Venue, VenueSocialLinks } from "@/types/domain";

export function VenueProfileForm({
  venue,
  initialLat,
  initialLng,
}: {
  venue: Venue;
  initialLat: number | null;
  initialLng: number | null;
}) {
  const router = useRouter();
  const [name, setName] = useState(venue.name);
  const [description, setDescription] = useState(venue.description ?? "");
  const [city, setCity] = useState(venue.city ?? "");
  const [address, setAddress] = useState(venue.address ?? "");
  const [logoUrl, setLogoUrl] = useState(venue.logo_url ?? "");
  const [coverUrl, setCoverUrl] = useState(venue.cover_url ?? "");
  const [galleryUrls, setGalleryUrls] = useState<string[]>(
    Array.isArray(venue.gallery_urls) ? venue.gallery_urls : [],
  );
  const [promoVideoUrl, setPromoVideoUrl] = useState(
    venue.promo_video_url ?? "",
  );
  const [socialLinks, setSocialLinks] = useState<VenueSocialLinks>({
    instagram: venue.social_links?.instagram ?? "",
    tiktok: venue.social_links?.tiktok ?? "",
    facebook: venue.social_links?.facebook ?? "",
    website: venue.social_links?.website ?? "",
    whatsapp: venue.social_links?.whatsapp ?? "",
  });
  const [latitude, setLatitude] = useState(
    initialLat !== null ? String(initialLat) : "",
  );
  const [longitude, setLongitude] = useState(
    initialLng !== null ? String(initialLng) : "",
  );
  const [busy, setBusy] = useState(false);
  const [mediaBusy, setMediaBusy] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function uploadBranding(file: File, target: "logo" | "cover") {
    setErrorMsg(null);
    setBusy(true);
    try {
      const formData = new FormData();
      formData.append("venueId", venue.id);
      formData.append("folder", "branding");
      formData.append("file", file);

      const res = await fetch("/api/admin/catalog/upload", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as { publicUrl?: string; error?: string };
      if (!res.ok || !data.publicUrl) {
        setErrorMsg(data.error ?? "No se pudo subir la imagen.");
        return;
      }
      if (target === "logo") setLogoUrl(data.publicUrl);
      else setCoverUrl(data.publicUrl);
      setFeedback("Imagen subida. Guardá los cambios para aplicarla.");
    } finally {
      setBusy(false);
    }
  }

  async function uploadSignedMedia(
    file: File,
    kind: "gallery" | "video",
  ): Promise<string | null> {
    const signRes = await fetch("/api/admin/venue/media-upload-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        venueId: venue.id,
        kind,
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

    if (!signRes.ok || !signData.objectPath || !signData.token || !signData.publicUrl) {
      setErrorMsg(signData.error ?? "No se pudo preparar la subida multimedia.");
      return null;
    }

    const supabase = createSupabaseBrowserClient();
    const { error: uploadErr } = await supabase.storage
      .from("venue-assets")
      .uploadToSignedUrl(signData.objectPath, signData.token, file, {
        contentType: file.type,
      });

    if (uploadErr) {
      setErrorMsg(`Error subiendo archivo: ${uploadErr.message}`);
      return null;
    }

    return signData.publicUrl;
  }

  async function handleGalleryUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setErrorMsg(null);
    setFeedback(null);

    const remaining = MAX_VENUE_GALLERY_PHOTOS - galleryUrls.length;
    if (remaining <= 0) {
      setErrorMsg(
        `Ya alcanzaste el máximo de ${MAX_VENUE_GALLERY_PHOTOS} fotos en la galería.`,
      );
      return;
    }

    const selected = Array.from(files).slice(0, remaining);
    if (files.length > remaining) {
      setErrorMsg(
        `Solo se cargaron ${remaining} foto(s) para respetar el máximo de ${MAX_VENUE_GALLERY_PHOTOS}.`,
      );
    }

    setMediaBusy("Subiendo fotos de galería...");
    try {
      const uploaded: string[] = [];
      for (const file of selected) {
        const url = await uploadSignedMedia(file, "gallery");
        if (url) uploaded.push(url);
      }
      if (uploaded.length > 0) {
        setGalleryUrls((prev) =>
          [...prev, ...uploaded].slice(0, MAX_VENUE_GALLERY_PHOTOS),
        );
        setFeedback(
          `${uploaded.length} foto(s) agregada(s) a la galería. Recordá guardar los cambios.`,
        );
      }
    } finally {
      setMediaBusy(null);
    }
  }

  async function handleVideoUpload(file: File | undefined) {
    if (!file) return;
    setErrorMsg(null);
    setFeedback(null);
    setMediaBusy("Subiendo video de presentación...");
    try {
      const url = await uploadSignedMedia(file, "video");
      if (url) {
        setPromoVideoUrl(url);
        setFeedback(
          "Video de presentación cargado. Guardá los cambios para publicarlo.",
        );
      }
    } finally {
      setMediaBusy(null);
    }
  }

  function moveGalleryPhoto(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= galleryUrls.length) return;
    setGalleryUrls((prev) => {
      const next = [...prev];
      const currentItem = next[index];
      const targetItem = next[target];
      if (!currentItem || !targetItem) return prev;
      next[index] = targetItem;
      next[target] = currentItem;
      return next;
    });
  }

  function detectLocation() {
    setErrorMsg(null);
    if (!navigator.geolocation) {
      setErrorMsg("Tu navegador no soporta geolocalización.");
      return;
    }
    const onSuccess = (pos: GeolocationPosition) => {
      setLatitude(pos.coords.latitude.toFixed(6));
      setLongitude(pos.coords.longitude.toFixed(6));
    };
    navigator.geolocation.getCurrentPosition(
      onSuccess,
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setErrorMsg(
            "Habilitá el permiso de ubicación en el navegador para detectar tus coordenadas.",
          );
          return;
        }
        navigator.geolocation.getCurrentPosition(
          onSuccess,
          () => {
            setErrorMsg(
              "No pudimos obtener la ubicación actual; podés ingresar latitud y longitud manualmente.",
            );
          },
          { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 },
        );
      },
      { enableHighAccuracy: true, timeout: 5000, maximumAge: 60000 },
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    setBusy(true);
    try {
      const latNum = latitude.trim() ? Number(latitude) : null;
      const lngNum = longitude.trim() ? Number(longitude) : null;

      const res = await fetch("/api/admin/venue", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          venueId: venue.id,
          name,
          description,
          city,
          address,
          logoUrl: logoUrl || null,
          coverUrl: coverUrl || null,
          galleryUrls,
          promoVideoUrl: promoVideoUrl || null,
          socialLinks,
          latitude: latNum,
          longitude: lngNum,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudo guardar.");
        return;
      }
      setFeedback("Perfil completo del boliche actualizado.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <GlassCard accent="violet" className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logoUrl}
            alt={`Logo de ${venue.name}`}
            className="h-12 w-12 rounded-2xl border border-white/20 object-cover shadow-md"
          />
        ) : (
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/5 text-xs font-bold text-[#FF8A3D]">
            Logo
          </div>
        )}
        <div>
          <h1 className="text-xl font-bold text-white">
            Perfil, Galería y Ubicación de {venue.name}
          </h1>
          <p className="text-xs text-zinc-300">
            Personalizá la presentación del boliche, sus redes sociales, hasta{" "}
            {MAX_VENUE_GALLERY_PHOTOS} fotos y 1 video de presentación.
          </p>
        </div>
      </div>

      {errorMsg && (
        <p
          role="alert"
          className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs text-rose-200"
        >
          {errorMsg}
        </p>
      )}
      {feedback && (
        <p className="rounded-xl bg-emerald-500/15 px-3 py-2 text-xs text-emerald-200">
          {feedback}
        </p>
      )}
      {mediaBusy && (
        <p className="rounded-xl bg-[#7C3AED]/20 px-3 py-2 text-xs text-violet-200">
          {mediaBusy}
        </p>
      )}

      <form onSubmit={handleSave} className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-zinc-300">
              Nombre del boliche
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-zinc-300">
              Ciudad / Barrio
            </label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Ej: Palermo, CABA"
              className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-zinc-300">
            Dirección
          </label>
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Av. Niceto Vega 5500"
            className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-zinc-300">
            Descripción del local, música, horarios y dress code
          </label>
          <textarea
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Contale a los clientes el estilo del boliche, música, horarios de apertura, código de vestimenta y sector VIP..."
            className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
          />
        </div>

        {/* Logo y portada */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2 rounded-xl border border-white/10 bg-white/5 p-3">
            <label className="block text-xs font-semibold text-white">
              Logo del boliche (marca e ítems)
            </label>
            <p className="text-[11px] text-zinc-400">
              Se muestra en todas las secciones del perfil y como marca de agua
              en las fotos de consumiciones.
            </p>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadBranding(f, "logo");
              }}
              className="w-full text-xs text-zinc-300"
            />
            {logoUrl && (
              <div className="flex items-center gap-2 pt-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={logoUrl}
                  alt="Vista previa del logo"
                  className="h-12 w-12 rounded-xl border border-white/15 object-cover"
                />
                <span className="truncate font-mono text-[11px] text-emerald-300">
                  Logo cargado
                </span>
              </div>
            )}
          </div>

          <div className="space-y-2 rounded-xl border border-white/10 bg-white/5 p-3">
            <label className="block text-xs font-semibold text-white">
              Foto de portada principal
            </label>
            <p className="text-[11px] text-zinc-400">
              Imagen destacada en la cabecera del perfil del local.
            </p>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadBranding(f, "cover");
              }}
              className="w-full text-xs text-zinc-300"
            />
            {coverUrl && (
              <div className="space-y-1 pt-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={coverUrl}
                  alt="Vista previa de portada"
                  className="h-16 w-full rounded-xl border border-white/15 object-cover"
                />
              </div>
            )}
          </div>
        </div>

        {/* Galería multimedia: hasta 10 fotos y 1 video */}
        <div className="space-y-4 rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white">
                Galería multimedia del boliche
              </h2>
              <p className="text-xs text-zinc-400">
                Subí hasta {MAX_VENUE_GALLERY_PHOTOS} fotos del local y un
                único video de presentación.
              </p>
            </div>
            <span className="glass-pill rounded-full px-3 py-1 font-mono text-xs text-[#FF8A3D]">
              {galleryUrls.length}/{MAX_VENUE_GALLERY_PHOTOS} fotos
            </span>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-zinc-200">
              Agregar fotos a la galería (JPG, PNG o WebP, máx. 10 MB c/u)
            </label>
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              disabled={
                busy ||
                mediaBusy !== null ||
                galleryUrls.length >= MAX_VENUE_GALLERY_PHOTOS
              }
              onChange={(e) => {
                handleGalleryUpload(e.target.files);
                e.currentTarget.value = "";
              }}
              className="w-full text-xs text-zinc-300 disabled:opacity-50"
            />

            {galleryUrls.length > 0 && (
              <div className="grid grid-cols-2 gap-2.5 pt-2 sm:grid-cols-3 md:grid-cols-5">
                {galleryUrls.map((url, idx) => (
                  <div
                    key={url}
                    className="group relative overflow-hidden rounded-xl border border-white/15 bg-black/50"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={url}
                      alt={`Galería ${idx + 1}`}
                      className="h-24 w-full object-cover"
                    />
                    <div className="flex items-center justify-between gap-1 bg-black/75 px-1.5 py-1 text-[10px] text-zinc-200">
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => moveGalleryPhoto(idx, -1)}
                          disabled={idx === 0}
                          className="cursor-pointer rounded bg-white/10 px-1.5 py-0.5 disabled:opacity-30"
                          title="Mover antes"
                        >
                          ←
                        </button>
                        <button
                          type="button"
                          onClick={() => moveGalleryPhoto(idx, 1)}
                          disabled={idx === galleryUrls.length - 1}
                          className="cursor-pointer rounded bg-white/10 px-1.5 py-0.5 disabled:opacity-30"
                          title="Mover después"
                        >
                          →
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setGalleryUrls((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                        className="cursor-pointer rounded bg-rose-500/25 px-1.5 py-0.5 text-rose-200 hover:bg-rose-500/40"
                        title="Quitar foto"
                      >
                        Quitar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-white/10 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-xs font-semibold text-zinc-200">
                Video de presentación (único video, MP4 / WebM / MOV, máx. 40 MB)
              </label>
              {promoVideoUrl && (
                <button
                  type="button"
                  onClick={() => setPromoVideoUrl("")}
                  className="cursor-pointer rounded-lg bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/35"
                >
                  Eliminar video actual
                </button>
              )}
            </div>
            <input
              type="file"
              accept="video/mp4,video/webm,video/quicktime"
              disabled={busy || mediaBusy !== null}
              onChange={(e) => {
                handleVideoUpload(e.target.files?.[0]);
                e.currentTarget.value = "";
              }}
              className="w-full text-xs text-zinc-300 disabled:opacity-50"
            />
            {promoVideoUrl && (
              <video
                src={promoVideoUrl}
                controls
                playsInline
                preload="metadata"
                className="max-h-56 w-full rounded-xl border border-white/15 bg-black object-cover"
              />
            )}
          </div>
        </div>

        {/* Redes sociales */}
        <div className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-4">
          <div>
            <h2 className="text-sm font-bold text-white">Redes sociales</h2>
            <p className="text-xs text-zinc-400">
              Agregá los enlaces o usuarios oficiales del boliche (ej:
              @miboliche o https://...).
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="block text-xs text-zinc-300">Instagram</label>
              <input
                type="text"
                value={socialLinks.instagram ?? ""}
                onChange={(e) =>
                  setSocialLinks((prev) => ({
                    ...prev,
                    instagram: e.target.value,
                  }))
                }
                placeholder="@amattisclub o https://instagram.com/..."
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs text-zinc-300">TikTok</label>
              <input
                type="text"
                value={socialLinks.tiktok ?? ""}
                onChange={(e) =>
                  setSocialLinks((prev) => ({
                    ...prev,
                    tiktok: e.target.value,
                  }))
                }
                placeholder="@amattisclub o https://tiktok.com/@..."
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs text-zinc-300">Facebook</label>
              <input
                type="text"
                value={socialLinks.facebook ?? ""}
                onChange={(e) =>
                  setSocialLinks((prev) => ({
                    ...prev,
                    facebook: e.target.value,
                  }))
                }
                placeholder="https://facebook.com/miboliche"
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs text-zinc-300">WhatsApp</label>
              <input
                type="text"
                value={socialLinks.whatsapp ?? ""}
                onChange={(e) =>
                  setSocialLinks((prev) => ({
                    ...prev,
                    whatsapp: e.target.value,
                  }))
                }
                placeholder="5493415551234 o https://wa.me/..."
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="block text-xs text-zinc-300">Sitio web</label>
              <input
                type="text"
                value={socialLinks.website ?? ""}
                onChange={(e) =>
                  setSocialLinks((prev) => ({
                    ...prev,
                    website: e.target.value,
                  }))
                }
                placeholder="https://miboliche.com"
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
              />
            </div>
          </div>
        </div>

        {/* Ubicación PostGIS */}
        <div className="space-y-2 rounded-xl border border-white/10 bg-white/5 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-white">
              Coordenadas PostGIS (Latitud / Longitud)
            </span>
            <button
              type="button"
              onClick={detectLocation}
              className="glass-pill cursor-pointer rounded-lg px-3 py-1 text-xs font-semibold text-[#FF8A3D]"
            >
              Usar mi ubicación actual
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="number"
              step="any"
              value={latitude}
              onChange={(e) => setLatitude(e.target.value)}
              placeholder="Latitud (ej: -34.5885)"
              className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs text-white"
            />
            <input
              type="number"
              step="any"
              value={longitude}
              onChange={(e) => setLongitude(e.target.value)}
              placeholder="Longitud (ej: -58.4316)"
              className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs text-white"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={busy || mediaBusy !== null}
          className="btn-pandapay-primary cursor-pointer rounded-xl px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {busy ? "Guardando..." : "Guardar perfil del boliche"}
        </button>
      </form>
    </GlassCard>
  );
}
