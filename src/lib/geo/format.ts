import { isValidCoordinates } from "@/modules/venues/contracts";

/**
 * Formatea una distancia en metros para lectura nocturna ("350 m", "1.2 km").
 */
export function formatDistanceMeters(meters: number | null): string | null {
  if (meters === null || !Number.isFinite(meters) || meters < 0) {
    return null;
  }
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

/**
 * Convierte lat/lng validados al formato WKT EWKT para columnas geography(Point, 4326).
 */
export function toPostGisPoint(lat: number, lng: number): string {
  if (!isValidCoordinates(lat, lng)) {
    throw new Error("Coordenadas geográficas inválidas.");
  }
  return `SRID=4326;POINT(${lng} ${lat})`;
}

/**
 * Decodifica un punto PostGIS (EWKB hex o GeoJSON) a { lat, lng }.
 */
export function parsePostGisPoint(
  raw: unknown,
): { lat: number; lng: number } | null {
  if (!raw) return null;

  if (typeof raw === "object" && raw !== null) {
    const geo = raw as { type?: string; coordinates?: unknown[] };
    if (
      geo.type === "Point" &&
      Array.isArray(geo.coordinates) &&
      geo.coordinates.length >= 2
    ) {
      const lng = Number(geo.coordinates[0]);
      const lat = Number(geo.coordinates[1]);
      return isValidCoordinates(lat, lng) ? { lat, lng } : null;
    }
    return null;
  }

  if (typeof raw !== "string") return null;
  const hex = raw.trim();
  if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length < 42 || hex.length % 2 !== 0) {
    return null;
  }

  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }

  const view = new DataView(bytes.buffer);
  const littleEndian = bytes[0] === 1;
  const wkbType = view.getUint32(1, littleEndian);
  const hasSrid = (wkbType & 0x20000000) !== 0;
  const coordOffset = hasSrid ? 9 : 5;

  if (bytes.byteLength < coordOffset + 16) return null;

  const lng = view.getFloat64(coordOffset, littleEndian);
  const lat = view.getFloat64(coordOffset + 8, littleEndian);

  return isValidCoordinates(lat, lng) ? { lat, lng } : null;
}
