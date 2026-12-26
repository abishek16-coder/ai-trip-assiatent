import { getRuntimeConfig } from "./env";
import type { Place, SkippedPlace, TripDay, TripSource } from "./schemas";

/**
 * Server-side geocoding with Nominatim (OpenStreetMap).
 *
 * Usage-policy compliance (https://operations.osmfoundation.org/policies/nominatim/):
 *  - descriptive User-Agent identifying the app (NOMINATIM_USER_AGENT),
 *  - results are cached (found: 30 days, not-found: 1 day),
 *  - requests are serialised through a single queue with >= 1.1s spacing,
 *    so the app never exceeds 1 request per second.
 *
 * The cache/queue are per server process. On serverless platforms each warm
 * instance keeps its own; cold starts start empty. See README.
 */

export type GeocodeOutcome =
  | { status: "found"; lat: number; lon: number; displayName: string }
  | { status: "not_found" }
  | { status: "unavailable" };

type CacheEntry = { outcome: GeocodeOutcome; storedAt: number };

const FOUND_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const NOT_FOUND_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 1500;
const MIN_INTERVAL_MS = 1100;
/** After a failed request, stop hammering Nominatim for a little while. */
const UNAVAILABLE_COOLDOWN_MS = 15_000;
const NOMINATIM_ENDPOINT = "https://nominatim.openstreetmap.org/search";

type GeocodeGlobals = typeof globalThis & {
  __roamwiseGeocodeCache?: Map<string, CacheEntry>;
  __roamwiseGeocodeQueue?: Promise<unknown>;
  __roamwiseGeocodeLastAt?: number;
  __roamwiseGeocodeInflight?: Map<string, Promise<GeocodeOutcome>>;
  __roamwiseGeocodeUnavailableUntil?: number;
};

function cacheMap(): Map<string, CacheEntry> {
  const g = globalThis as GeocodeGlobals;
  if (!g.__roamwiseGeocodeCache) g.__roamwiseGeocodeCache = new Map<string, CacheEntry>();
  return g.__roamwiseGeocodeCache;
}

function inflightMap(): Map<string, Promise<GeocodeOutcome>> {
  const g = globalThis as GeocodeGlobals;
  if (!g.__roamwiseGeocodeInflight) g.__roamwiseGeocodeInflight = new Map<string, Promise<GeocodeOutcome>>();
  return g.__roamwiseGeocodeInflight;
}

export function normalizeGeocodeQuery(query: string): string {
  return query.toLowerCase().replace(/\s+/g, " ").trim();
}

function putInCache(key: string, outcome: GeocodeOutcome): void {
  const cache = cacheMap();
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, { outcome, storedAt: Date.now() });
}

/** Runs `task` strictly after the previous task, at least 1.1s after its own start. */
function throughQueue<T>(task: () => Promise<T>): Promise<T> {
  const g = globalThis as GeocodeGlobals;
  const previous = g.__roamwiseGeocodeQueue ?? Promise.resolve();
  const run = previous.then(async () => {
    const lastAt = g.__roamwiseGeocodeLastAt ?? 0;
    const wait = MIN_INTERVAL_MS - (Date.now() - lastAt);
    if (wait > 0) {
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
    g.__roamwiseGeocodeLastAt = Date.now();
    return task();
  });
  // Keep the chain alive even if a task rejects.
  g.__roamwiseGeocodeQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export async function geocodePlace(query: string): Promise<GeocodeOutcome> {
  const key = normalizeGeocodeQuery(query);
  if (!key) return { status: "not_found" };

  const cache = cacheMap();
  const cached = cache.get(key);
  if (cached) {
    const ttl = cached.outcome.status === "found" ? FOUND_TTL_MS : NOT_FOUND_TTL_MS;
    if (Date.now() - cached.storedAt < ttl) return cached.outcome;
    cache.delete(key);
  }

  const inflight = inflightMap();
  const pending = inflight.get(key);
  if (pending) return pending;

  // Recent failure? Skip straight to "unavailable" instead of queuing 20 slow requests.
  const g = globalThis as GeocodeGlobals;
  if ((g.__roamwiseGeocodeUnavailableUntil ?? 0) > Date.now()) {
    return { status: "unavailable" };
  }

  const request = (async (): Promise<GeocodeOutcome> => {
    const { nominatimUserAgent } = getRuntimeConfig();
    const url = `${NOMINATIM_ENDPOINT}?format=jsonv2&limit=1&addressdetails=0&q=${encodeURIComponent(key)}`;
    try {
      const response = await throughQueue(() =>
        fetch(url, {
          headers: {
            "User-Agent": nominatimUserAgent,
            Accept: "application/json",
            "Accept-Language": "en",
          },
          signal: AbortSignal.timeout(10_000),
          cache: "no-store",
        }),
      );

      if (!response.ok) {
        console.warn(`[geocode] Nominatim responded ${response.status} for "${key}"`);
        g.__roamwiseGeocodeUnavailableUntil = Date.now() + UNAVAILABLE_COOLDOWN_MS;
        return { status: "unavailable" };
      }

      const data: unknown = await response.json();
      const first: unknown = Array.isArray(data) ? data[0] : undefined;
      const lat = first && typeof first === "object" ? Number((first as { lat?: unknown }).lat) : Number.NaN;
      const lon = first && typeof first === "object" ? Number((first as { lon?: unknown }).lon) : Number.NaN;
      const displayName =
        first && typeof first === "object" && typeof (first as { display_name?: unknown }).display_name === "string"
          ? ((first as { display_name: string }).display_name)
          : query;

      if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
        const notFound: GeocodeOutcome = { status: "not_found" };
        putInCache(key, notFound);
        return notFound;
      }

      const found: GeocodeOutcome = { status: "found", lat, lon, displayName };
      putInCache(key, found);
      return found;
    } catch (error) {
      console.warn(`[geocode] Nominatim request failed for "${key}":`, (error as Error).message);
      g.__roamwiseGeocodeUnavailableUntil = Date.now() + UNAVAILABLE_COOLDOWN_MS;
      return { status: "unavailable" };
    }
  })();

  inflight.set(key, request);
  try {
    return await request;
  } finally {
    inflight.delete(key);
  }
}

function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Small deterministic offset (~0.5–1.3 km) so sample stops around one city do not stack on one pin. */
function mockOffset(day: number, activityIndex: number, destination: string): { lat: number; lon: number } {
  const hash = hashString(`${destination.toLowerCase()}|${day}|${activityIndex}`);
  const angle = ((hash % 360) * Math.PI) / 180;
  const radius = 0.004 + ((hash >>> 9) % 9) * 0.0011;
  return {
    lat: Number((Math.sin(angle) * radius).toFixed(5)),
    lon: Number((Math.cos(angle) * radius).toFixed(5)),
  };
}

function clampLatitude(value: number): number {
  return Math.min(90, Math.max(-90, Number(value.toFixed(6))));
}

function clampLongitude(value: number): number {
  return Math.min(180, Math.max(-180, Number(value.toFixed(6))));
}

export type GeocodedTrip = { places: Place[]; skippedPlaces: SkippedPlace[] };

/**
 * Geocodes every activity (optionally only one day) and returns marker data
 * plus an explicit list of places that could not be located.
 *
 * Mock itineraries use generic stop names, so their single geocode query is
 * the destination itself; markers are spread around it with a tiny
 * deterministic offset and flagged `approximate: true`.
 */
export async function geocodeTripDays(
  days: TripDay[],
  destination: string,
  source: TripSource,
  onlyDay?: number,
): Promise<GeocodedTrip> {
  const places: Place[] = [];
  const skippedPlaces: SkippedPlace[] = [];

  for (const day of days) {
    if (onlyDay !== undefined && day.day !== onlyDay) continue;

    for (let activityIndex = 0; activityIndex < day.activities.length; activityIndex++) {
      const activity = day.activities[activityIndex];
      const query = source === "mock" ? destination : `${activity.name}, ${destination}`;
      const outcome = await geocodePlace(query);

      if (outcome.status === "found") {
        let lat = outcome.lat;
        let lon = outcome.lon;
        let approximate = false;

        if (source === "mock") {
          const offset = mockOffset(day.day, activityIndex, destination);
          lat = clampLatitude(lat + offset.lat);
          lon = clampLongitude(lon + offset.lon);
          approximate = true;
        }

        places.push({
          day: day.day,
          activityIndex,
          name: activity.name,
          query,
          lat,
          lon,
          displayName: outcome.displayName,
          approximate,
        });
      } else {
        skippedPlaces.push({
          day: day.day,
          activityIndex,
          name: activity.name,
          reason: outcome.status === "not_found" ? "Not found on OpenStreetMap" : "Geocoding service unavailable",
        });
      }
    }
  }

  return { places, skippedPlaces };
}

/** Replace one day's markers after "regenerate this day", keeping all other days untouched. */
export function mergeDayGeocoding(
  existingPlaces: Place[],
  existingSkipped: SkippedPlace[],
  dayNumber: number,
  newPlaces: Place[],
  newSkipped: SkippedPlace[],
): GeocodedTrip {
  return {
    places: [...existingPlaces.filter((place) => place.day !== dayNumber), ...newPlaces].sort(
      (a, b) => a.day - b.day || a.activityIndex - b.activityIndex,
    ),
    skippedPlaces: [...existingSkipped.filter((place) => place.day !== dayNumber), ...newSkipped].sort(
      (a, b) => a.day - b.day || a.activityIndex - b.activityIndex,
    ),
  };
}

/** Summary sentence used in the UI when some stops could not be geocoded. */
export function describeSkippedPlaces(skipped: SkippedPlace[]): string | null {
  if (skipped.length === 0) return null;
  const unavailable = skipped.filter((place) => place.reason !== "Not found on OpenStreetMap").length;
  const notFound = skipped.length - unavailable;
  const parts: string[] = [];
  if (notFound > 0) parts.push(`${notFound} place${notFound === 1 ? "" : "s"} could not be found on OpenStreetMap`);
  if (unavailable > 0) parts.push(`${unavailable} place${unavailable === 1 ? "" : "s"} could not be checked because the geocoding service was unavailable`);
  return `${parts.join(" and ")} — ${skipped.length === 1 ? "it is" : "they are"} left off the map.`;
}
