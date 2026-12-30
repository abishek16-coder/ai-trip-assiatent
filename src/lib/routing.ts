import { getRuntimeConfig } from "./env";
import { mapboxRoute } from "./places/mapbox";
import type { Place, TripRoute } from "./schemas";

/**
 * Optional road-route geometry for each day's stops, fetched from Mapbox
 * Directions after geocoding succeeds. Only live geocoding + NEXT_PUBLIC_MAPBOX_TOKEN
 * produces routes; in mock mode this returns [] and the map falls back to
 * dashed straight sequence lines. Routing failures never fail a trip.
 */

const ROUTE_MIN_INTERVAL_MS = 150;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function buildRoutesForPlaces(places: Place[], onlyDays?: number[]): Promise<TripRoute[]> {
  const config = getRuntimeConfig();
  if (config.geocodeMode !== "google" || !config.mapboxToken) return [];

  const byDay = new Map<number, Place[]>();
  for (const place of places) {
    if (onlyDays && !onlyDays.includes(place.day)) continue;
    // Never route illustrative offsets as if they were real addresses.
    if (place.approximate) continue;
    const list = byDay.get(place.day) ?? [];
    list.push(place);
    byDay.set(place.day, list);
  }

  const routes: TripRoute[] = [];
  const days = [...byDay.keys()].sort((a, b) => a - b);
  for (let i = 0; i < days.length; i++) {
    const day = days[i];
    const stops = byDay.get(day)!.slice().sort((a, b) => a.activityIndex - b.activityIndex);
    if (stops.length < 2) continue;
    if (i > 0) await sleep(ROUTE_MIN_INTERVAL_MS);
    const route = await mapboxRoute(
      stops.map((place) => [place.lat, place.lon] as [number, number]),
      config.mapboxToken,
      day,
    );
    if (route) routes.push(route);
  }
  return routes;
}

/** Replace one day's road route after "regenerate this day". */
export function mergeDayRoutes(existing: TripRoute[], dayNumber: number, newRoutes: TripRoute[]): TripRoute[] {
  return [...existing.filter((route) => route.day !== dayNumber), ...newRoutes].sort((a, b) => a.day - b.day);
}
