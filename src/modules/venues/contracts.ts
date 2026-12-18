import type { VenueSocialLinks, VenueStatus } from "@/types/domain";

export const MAX_VENUE_GALLERY_PHOTOS = 10;

export const VENUE_SOCIAL_LABELS: Record<keyof VenueSocialLinks, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  facebook: "Facebook",
  website: "Sitio web",
  whatsapp: "WhatsApp",
};

export interface NearbyVenuesQuery {
  latitude: number;
  longitude: number;
  radiusMeters: number;
  searchText?: string;
}

export interface VenueSummary {
  id: string;
  name: string;
  slug: string;
  venueCode: string;
  address: string | null;
  city: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  distanceMeters: number | null;
  status: VenueStatus;
}

export function isValidCoordinates(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function sanitizeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function normalizeSocialUrl(
  platform: keyof VenueSocialLinks,
  raw: unknown,
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw === null || raw === undefined) {
    return { ok: true, value: null };
  }
  if (typeof raw !== "string") {
    return { ok: false, error: `Enlace inválido para ${VENUE_SOCIAL_LABELS[platform]}.` };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: null };
  }

  // Bloquea esquemas peligrosos explícitos
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^https?:/i.test(trimmed)) {
    return {
      ok: false,
      error: `El enlace de ${VENUE_SOCIAL_LABELS[platform]} debe usar http:// o https://.`,
    };
  }

  let candidate = trimmed;

  if (!/^https?:/i.test(candidate)) {
    if (platform === "whatsapp") {
      const digits = candidate.replace(/[^\d]/g, "");
      if (digits.length >= 6 && !candidate.includes("/")) {
        candidate = `https://wa.me/${digits}`;
      } else if (candidate.includes(".")) {
        candidate = `https://${candidate}`;
      } else {
        return {
          ok: false,
          error: "Ingresá un número válido o enlace https://wa.me/... para WhatsApp.",
        };
      }
    } else if (platform === "instagram") {
      const clean = candidate.replace(/^@/, "");
      const isIgDomain =
        !trimmed.startsWith("@") &&
        /^(www\.)?(instagram\.com|instagr\.am)(\/|$)/i.test(clean);
      candidate = isIgDomain
        ? `https://${clean}`
        : `https://instagram.com/${clean}`;
    } else if (platform === "tiktok") {
      const isTiktokDomain =
        !trimmed.startsWith("@") &&
        /^(www\.)?tiktok\.com(\/|$)/i.test(candidate);
      if (isTiktokDomain) {
        candidate = `https://${candidate}`;
      } else {
        const clean = candidate.startsWith("@") ? candidate : `@${candidate}`;
        candidate = `https://www.tiktok.com/${clean}`;
      }
    } else if (platform === "facebook") {
      const clean = candidate.replace(/^@/, "");
      const isFbDomain =
        !trimmed.startsWith("@") &&
        /^(www\.|m\.)?(facebook\.com|fb\.com)(\/|$)/i.test(clean);
      candidate = isFbDomain
        ? `https://${clean}`
        : `https://facebook.com/${clean}`;
    } else {
      if (!candidate.includes(".")) {
        return {
          ok: false,
          error: "El sitio web debe ser una URL válida (ej: https://miboliche.com).",
        };
      }
      candidate = `https://${candidate}`;
    }
  }

  const sanitized = sanitizeHttpUrl(candidate);
  if (!sanitized) {
    return {
      ok: false,
      error: `El enlace de ${VENUE_SOCIAL_LABELS[platform]} no es válido.`,
    };
  }

  return { ok: true, value: sanitized };
}

export function sanitizeVenueSocialLinks(
  input: unknown,
): { ok: true; links: VenueSocialLinks } | { ok: false; error: string } {
  if (input === null || input === undefined) {
    return { ok: true, links: {} };
  }
  if (typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "Formato inválido en redes sociales." };
  }

  const record = input as Record<string, unknown>;
  const links: VenueSocialLinks = {};
  const platforms = Object.keys(VENUE_SOCIAL_LABELS) as Array<keyof VenueSocialLinks>;

  for (const key of platforms) {
    const res = normalizeSocialUrl(key, record[key]);
    if (!res.ok) return res;
    if (res.value) {
      links[key] = res.value;
    }
  }

  return { ok: true, links };
}

export function sanitizeGalleryUrls(
  input: unknown,
): { ok: true; urls: string[] } | { ok: false; error: string } {
  if (input === null || input === undefined) {
    return { ok: true, urls: [] };
  }
  if (!Array.isArray(input)) {
    return { ok: false, error: "La galería debe enviarse como lista de URLs." };
  }

  const seen = new Set<string>();
  const urls: string[] = [];

  for (const item of input) {
    if (typeof item !== "string" || !item.trim()) continue;
    const clean = sanitizeHttpUrl(item);
    if (!clean) {
      return { ok: false, error: "Una de las URLs de la galería no es válida." };
    }
    if (!seen.has(clean)) {
      seen.add(clean);
      urls.push(clean);
    }
  }

  if (urls.length > MAX_VENUE_GALLERY_PHOTOS) {
    return {
      ok: false,
      error: `La galería admite como máximo ${MAX_VENUE_GALLERY_PHOTOS} fotos.`,
    };
  }

  return { ok: true, urls };
}

export function sanitizePromoVideoUrl(
  input: unknown,
): { ok: true; url: string | null } | { ok: false; error: string } {
  if (input === null || input === undefined || input === "") {
    return { ok: true, url: null };
  }
  const clean = sanitizeHttpUrl(input);
  if (!clean) {
    return { ok: false, error: "La URL del video de presentación no es válida." };
  }
  return { ok: true, url: clean };
}
