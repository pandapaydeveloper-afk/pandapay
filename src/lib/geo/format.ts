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
