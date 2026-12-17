import type { VenueStatus } from "@/types/domain";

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
