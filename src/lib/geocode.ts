import { getRuntimeConfig } from "./env";
import { googlePlacesGeocode } from "./places/google";
import { SKIPPED_REASON_NOT_FOUND, SKIPPED_REASON_UNAVAILABLE } from "./public-trip";
import type { Place, SkippedPlace, TripDay, TripSource } from "./schemas";

/**
 * Server-side geocoding.
 *
 * Live mode uses Geoapify's geocoding API (free tier). Results are cached
 * (found: 30 days, not-found: 1 day), identical in-flight lookups are shared,
 * requests are spaced at least 250 ms apart (under Geoapify's 5 req/s limit)
 * and a short cooldown prevents hammering the API after a failure.
 *
 * Zero-key / MOCK_MODE mode uses a clearly-labelled deterministic mock: stops
 * are placed at illustrative offsets around the destination (from a small
 * built-in gazetteer or a stable pseudo-location). Never presented as exact.
 */

export type GeocodeOutcome =
  | { status: "found"; lat: number; lon: number; displayName: string; approximate?: boolean }
  | { status: "not_found" }
  | { status: "unavailable" };

type CacheEntry = { outcome: GeocodeOutcome; storedAt: number };

const FOUND_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const NOT_FOUND_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 1500;
/** Geoapify free tier allows 5 requests/second; stay comfortably under it. */
const MIN_INTERVAL_MS = 250;
/** After a failed request, wait a little before calling Geoapify again. */
const UNAVAILABLE_COOLDOWN_MS = 15_000;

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

/** Clears caches/cooldowns — used by unit tests. */
export function resetGeocodeStateForTests(): void {
  const g = globalThis as GeocodeGlobals;
  g.__roamwiseGeocodeCache?.clear();
  g.__roamwiseGeocodeInflight?.clear();
  g.__roamwiseGeocodeQueue = undefined;
  g.__roamwiseGeocodeLastAt = undefined;
  g.__roamwiseGeocodeUnavailableUntil = undefined;
}

/** Runs `task` strictly after the previous task, at least `MIN_INTERVAL_MS` after its own start. */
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

/* -------------------------------------------------------------------------- */
/*                      Zero-key mock geocoder (illustrative)                 */
/* -------------------------------------------------------------------------- */

/** Small gazetteer of common destinations so sample maps start near the right region. */
const SAMPLE_DESTINATIONS: Record<string, [number, number]> = {
  agra: [27.1767, 78.0081],
  ahmedabad: [23.0225, 72.5714],
  ajmer: [26.4499, 74.6399],
  alappuzha: [9.4981, 76.3388],
  alleppey: [9.4981, 76.3388],
  amritsar: [31.634, 74.8723],
  andaman: [11.7401, 92.6586],
  "mount abu": [24.5926, 72.7156],
  bengaluru: [12.9716, 77.5946],
  bangalore: [12.9716, 77.5946],
  bhopal: [23.2599, 77.4126],
  bhubaneswar: [20.2961, 85.8245],
  chennai: [13.0827, 80.2707],
  coimbatore: [11.0168, 76.9558],
  coorg: [12.3375, 75.8069],
  darjeeling: [27.036, 88.2627],
  dehradun: [30.3165, 78.0322],
  delhi: [28.6139, 77.209],
  dharamshala: [32.219, 76.3234],
  gangtok: [27.3389, 88.6065],
  goa: [15.2993, 74.124],
  guwahati: [26.1445, 91.7362],
  gulmarg: [34.0484, 74.3805],
  hampi: [15.335, 76.46],
  haridwar: [29.9457, 78.1642],
  hyderabad: [17.385, 78.4867],
  jaipur: [26.9124, 75.7873],
  jaisalmer: [26.9157, 70.9083],
  jodhpur: [26.2389, 73.0243],
  "jim corbett": [29.53, 78.7747],
  kasol: [32.01, 77.3148],
  kanyakumari: [8.0883, 77.5385],
  kaza: [32.2262, 78.07],
  kerala: [10.1632, 76.6413],
  khajuraho: [24.8318, 79.9199],
  kochi: [9.9312, 76.2673],
  kolkata: [22.5726, 88.3639],
  kutch: [23.7337, 69.8597],
  ladakh: [34.1526, 77.5771],
  leh: [34.1526, 77.5771],
  lucknow: [26.8467, 80.9462],
  madurai: [9.9252, 78.1198],
  manali: [32.2396, 77.1887],
  mumbai: [19.076, 72.8777],
  munnar: [10.0889, 77.0595],
  mussoorie: [30.4598, 78.0648],
  mysuru: [12.2958, 76.6394],
  mysore: [12.2958, 76.6394],
  nagpur: [21.1458, 79.0882],
  nainital: [29.3919, 79.4542],
  ooty: [11.4064, 76.6932],
  patna: [25.5941, 85.1376],
  pondicherry: [11.9416, 79.8083],
  puducherry: [11.9416, 79.8083],
  pune: [18.5204, 73.8567],
  puri: [19.8135, 85.8312],
  pushkar: [26.4899, 74.5511],
  raipur: [21.2514, 81.6296],
  ranchi: [23.3441, 85.3096],
  ranthambore: [26.0173, 76.5026],
  "rann of kutch": [23.7337, 69.8597],
  rishikesh: [30.0869, 78.2676],
  shillong: [25.5788, 91.8933],
  shimla: [31.1048, 77.1734],
  spiti: [32.2464, 78.032],
  srinagar: [34.0837, 74.7973],
  surat: [21.1702, 72.8311],
  tawang: [27.5861, 91.8665],
  udaipur: [24.5854, 73.7125],
  varanasi: [25.3176, 82.9739],
  ziro: [27.5449, 93.8393],
};

function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Deterministic mock destination location in the India region. */
export function mockDestinationLocation(destination: string): { lat: number; lon: number } {
  const key = normalizeGeocodeQuery(destination);
  // "Munnar, Kerala" should resolve to Munnar (the specific place), not Kerala.
  const firstPart = key.split(",")[0]?.trim() ?? "";
  if (firstPart && SAMPLE_DESTINATIONS[firstPart]) {
    const coords = SAMPLE_DESTINATIONS[firstPart];
    return { lat: coords[0], lon: coords[1] };
  }
  // Otherwise the longest matching gazetteer entry wins (e.g. "rann of kutch" before "kutch").
  let best: { name: string; coords: [number, number] } | null = null;
  for (const [name, coords] of Object.entries(SAMPLE_DESTINATIONS)) {
    if (key.includes(name) && (!best || name.length > best.name.length)) {
      best = { name, coords };
    }
  }
  if (best) return { lat: best.coords[0], lon: best.coords[1] };

  const hash = hashString(key || "india");
  const lat = 8 + ((hash % 24000) / 1000); // 8..32°N
  const lon = 72 + (((hash >>> 8) % 20000) / 1000); // 72..92°E
  return { lat: Number(lat.toFixed(4)), lon: Number(lon.toFixed(4)) };
}

function mockGeocode(key: string, original: string): GeocodeOutcome {
  const point = mockDestinationLocation(key);
  return {
    status: "found",
    lat: point.lat,
    lon: point.lon,
    displayName: `${original} (sample location)`,
    approximate: true,
  };
}

/* -------------------------------------------------------------------------- */
/*                                 Geocoding                                  */
/* -------------------------------------------------------------------------- */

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

  const config = getRuntimeConfig();

  // Zero-key / MOCK_MODE: deterministic illustrative location; no network call.
  if (config.geocodeMode === "mock" || !config.googlePlacesApiKey) {
    const outcome = mockGeocode(key, query.trim());
    putInCache(key, outcome);
    return outcome;
  }

  // Recent failure? Skip straight to "unavailable" instead of queuing slow requests.
  const g = globalThis as GeocodeGlobals;
  if ((g.__roamwiseGeocodeUnavailableUntil ?? 0) > Date.now()) {
    return { status: "unavailable" };
  }

  const apiKey = config.googlePlacesApiKey;
  const request = (async (): Promise<GeocodeOutcome> => {
    const result = await throughQueue(() => googlePlacesGeocode(key, apiKey));

    if (result.status === "found") {
      const found: GeocodeOutcome = {
        status: "found",
        lat: result.place.lat,
        lon: result.place.lon,
        displayName: result.place.displayName,
        approximate: false,
      };
      putInCache(key, found);
      return found;
    }

    if (result.status === "not_found") {
      const notFound: GeocodeOutcome = { status: "not_found" };
      putInCache(key, notFound);
      return notFound;
    }

    console.warn(`[geocode] Google Places unavailable for "${key}": ${result.reason}`);
    g.__roamwiseGeocodeUnavailableUntil = Date.now() + UNAVAILABLE_COOLDOWN_MS;
    return { status: "unavailable" };
  })();

  inflight.set(key, request);
  try {
    return await request;
  } finally {
    inflight.delete(key);
  }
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
 * When the geocoder is in mock mode (no Geoapify key / MOCK_MODE=true) or the
 * itinerary itself is a sample, pins are spread around the destination with a
 * tiny deterministic offset and flagged `approximate: true`.
 */
export async function geocodeTripDays(
  days: TripDay[],
  destination: string,
  source: TripSource,
  onlyDay?: number,
): Promise<GeocodedTrip> {
  const places: Place[] = [];
  const skippedPlaces: SkippedPlace[] = [];
  const geocoderMock = getRuntimeConfig().geocodeMode === "mock";

  for (const day of days) {
    if (onlyDay !== undefined && day.day !== onlyDay) continue;

    for (let activityIndex = 0; activityIndex < day.activities.length; activityIndex++) {
      const activity = day.activities[activityIndex];
      const useDestinationOnly = source === "mock" || geocoderMock;
      const query = useDestinationOnly ? destination : `${activity.name}, ${destination}`;
      const outcome = await geocodePlace(query);

      if (outcome.status === "found") {
        let lat = outcome.lat;
        let lon = outcome.lon;
        const approximate = outcome.approximate === true || source === "mock";

        if (approximate) {
          const offset = mockOffset(day.day, activityIndex, destination);
          lat = clampLatitude(lat + offset.lat);
          lon = clampLongitude(lon + offset.lon);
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
          reason: outcome.status === "not_found" ? SKIPPED_REASON_NOT_FOUND : SKIPPED_REASON_UNAVAILABLE,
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
