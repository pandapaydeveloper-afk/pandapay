"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import type { Venue } from "@/types/domain";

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
  const [latitude, setLatitude] = useState(
    initialLat !== null ? String(initialLat) : "",
  );
  const [longitude, setLongitude] = useState(
    initialLng !== null ? String(initialLng) : "",
  );
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function uploadBranding(
    file: File,
    target: "logo" | "cover",
  ) {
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

  function detectLocation() {
    if (!navigator.geolocation) {
      setErrorMsg("Tu navegador no soporta geolocalización.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
      },
      () => {
        setErrorMsg("No pudimos obtener la ubicación actual del navegador.");
      },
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
          latitude: latNum,
          longitude: lngNum,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudo guardar.");
        return;
      }
      setFeedback("Información y ubicación del boliche actualizadas.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <GlassCard accent="violet" className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-white">
          Perfil y Ubicación de {venue.name}
        </h1>
        <p className="text-xs text-zinc-300">
          Las coordenadas geográficas permiten que los clientes te encuentren por
          cercanía desde la app.
        </p>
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

      <form onSubmit={handleSave} className="space-y-4">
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
            Descripción / Género musical
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Electrónica, Cachengue & House..."
            className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 rounded-xl border border-white/10 bg-white/5 p-3">
            <label className="block text-xs font-semibold text-white">
              Logo del boliche
            </label>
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
              <p className="truncate font-mono text-[11px] text-emerald-300">
                {logoUrl}
              </p>
            )}
          </div>

          <div className="space-y-1.5 rounded-xl border border-white/10 bg-white/5 p-3">
            <label className="block text-xs font-semibold text-white">
              Foto de portada
            </label>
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
              <p className="truncate font-mono text-[11px] text-emerald-300">
                {coverUrl}
              </p>
            )}
          </div>
        </div>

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
          disabled={busy}
          className="btn-pandapay-primary cursor-pointer rounded-xl px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {busy ? "Guardando..." : "Guardar perfil del boliche"}
        </button>
      </form>
    </GlassCard>
  );
}
