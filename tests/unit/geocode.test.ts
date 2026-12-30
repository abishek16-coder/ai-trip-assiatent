import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { generateMockItinerary } from "../../src/lib/ai/mock";
import {
  geocodePlace,
  geocodeTripDays,
  mergeDayGeocoding,
  mockDestinationLocation,
  resetGeocodeStateForTests,
} from "../../src/lib/geocode";
import { googlePlacesGeocode } from "../../src/lib/places/google";
import { mapboxRoute } from "../../src/lib/places/mapbox";
import { buildRoutesForPlaces, mergeDayRoutes } from "../../src/lib/routing";
import type { Place, TripDay } from "../../src/lib/schemas";
import { clearAppEnv, jsonResponse, queuedFetch, sampleInput, setEnv } from "./helpers";

function withGlobalFetch(fetchImpl: typeof fetch): () => void {
  const original = globalThis.fetch;
  globalThis.fetch = fetchImpl;
  return () => {
    globalThis.fetch = original;
  };
}

describe("Google Places & Mapbox REST clients", () => {
  it("parses a Google Places text search hit and sends expected headers", async () => {
    const { fetchImpl, calls } = queuedFetch([
      jsonResponse({
        places: [
          {
            displayName: { text: "Munnar" },
            formattedAddress: "Munnar, Kerala, India",
            location: { latitude: 10.0889, longitude: 77.0595 },
          },
        ],
      }),
    ]);
    const result = await googlePlacesGeocode("Munnar, Kerala", "AIza-key", fetchImpl);
    assert.deepEqual(result, {
      status: "found",
      place: { lat: 10.0889, lon: 77.0595, displayName: "Munnar, Kerala, India" },
    });
    assert.equal(calls[0].url, "https://places.googleapis.com/v1/places:searchText");
    const headers = new Headers(calls[0].init?.headers);
    assert.equal(headers.get("X-Goog-Api-Key"), "AIza-key");
  });

  it("reports not_found for empty or invalid Google Places results", async () => {
    const empty = queuedFetch([jsonResponse({ places: [] })]);
    assert.deepEqual(await googlePlacesGeocode("nowhere", "k", empty.fetchImpl), { status: "not_found" });

    const invalid = queuedFetch([jsonResponse({ places: [{ displayName: { text: "bad" } }] })]);
    assert.deepEqual(await googlePlacesGeocode("bad", "k", invalid.fetchImpl), { status: "not_found" });
  });

  it("returns unavailable on Google Places HTTP errors, invalid JSON or network failure", async () => {
    const http = queuedFetch([jsonResponse({ error: "limit" }, 429)]);
    assert.equal((await googlePlacesGeocode("x", "k", http.fetchImpl)).status, "unavailable");

    const badJson = queuedFetch([new Response("not json", { status: 200 })]);
    assert.equal((await googlePlacesGeocode("x", "k", badJson.fetchImpl)).status, "unavailable");

    const network = queuedFetch([new Error("ENOTFOUND")]);
    const c = await googlePlacesGeocode("x", "k", network.fetchImpl);
    assert.equal(c.status, "unavailable");
    if (c.status === "unavailable") assert.match(c.reason, /ENOTFOUND/);
  });

  it("converts Mapbox Directions GeoJSON geometry to [lat, lon]", async () => {
    const { fetchImpl, calls } = queuedFetch([
      jsonResponse({
        routes: [
          {
            geometry: {
              type: "LineString",
              coordinates: [
                [77.0, 10.0],
                [77.1, 10.1],
              ],
            },
          },
        ],
      }),
    ]);
    const route = await mapboxRoute(
      [
        [10.0, 77.0],
        [10.1, 77.1],
      ],
      "pk.test",
      2,
      fetchImpl,
    );
    assert.deepEqual(route, {
      day: 2,
      coordinates: [
        [10.0, 77.0],
        [10.1, 77.1],
      ],
      provider: "mapbox",
    });
    assert.match(calls[0].url, /api\.mapbox\.com\/directions\/v5\/mapbox\/driving\/77,10;77\.1,10\.1/);
  });
});

describe("geocodePlace: caching, dedupe, cooldown and mock mode", () => {
  let restoreFetch: (() => void) | null = null;

  beforeEach(() => {
    clearAppEnv();
    resetGeocodeStateForTests();
  });

  afterEach(() => {
    restoreFetch?.();
    restoreFetch = null;
    resetGeocodeStateForTests();
    clearAppEnv();
  });

  it("mock mode (no key): deterministic illustrative geocode with zero network calls", async () => {
    restoreFetch = withGlobalFetch((async () => {
      throw new Error("network must not be called in mock geocode mode");
    }) as typeof fetch);
    const first = await geocodePlace("Munnar, Kerala");
    const second = await geocodePlace("  munnar,   kerala ");
    assert.equal(first.status, "found");
    assert.deepEqual(second, first);
    if (first.status === "found") {
      assert.equal(first.approximate, true);
      assert.match(first.displayName, /\(sample location\)/);
      assert.ok(Math.abs(first.lat - 10.0889) < 0.01);
      assert.ok(Math.abs(first.lon - 77.0595) < 0.01);
    }
    assert.deepEqual(await geocodePlace("   "), { status: "not_found" });
  });

  it("mock destination location is deterministic, in the India region, and gazetteer-backed", () => {
    assert.deepEqual(mockDestinationLocation("Goa"), { lat: 15.2993, lon: 74.124 });
    assert.deepEqual(mockDestinationLocation("Rann of Kutch"), { lat: 23.7337, lon: 69.8597 });
    const unknown = mockDestinationLocation("Atlantis");
    assert.deepEqual(mockDestinationLocation("Atlantis"), unknown);
    assert.ok(unknown.lat >= 8 && unknown.lat <= 32, "lat within India-ish band");
    assert.ok(unknown.lon >= 72 && unknown.lon <= 92, "lon within India-ish band");
  });

  it("live mode geocodes, caches found results, and does not refetch", async () => {
    setEnv({ GOOGLE_PLACES_API_KEY: "AIza-key" });
    const { fetchImpl, calls } = queuedFetch([
      jsonResponse({
        places: [{ formattedAddress: "Tea Estate, Munnar", location: { latitude: 10.1, longitude: 77.2 } }],
      }),
    ]);
    restoreFetch = withGlobalFetch(fetchImpl);

    const first = await geocodePlace("Tea Estate, Munnar");
    assert.deepEqual(first, {
      status: "found",
      lat: 10.1,
      lon: 77.2,
      displayName: "Tea Estate, Munnar",
      approximate: false,
    });
    const second = await geocodePlace("tea estate,   munnar");
    assert.deepEqual(second, first);
    assert.equal(calls.length, 1);
  });

  it("live mode caches not-found results and dedupes identical in-flight lookups", async () => {
    setEnv({ GOOGLE_PLACES_API_KEY: "AIza-key" });
    const notFound = queuedFetch([jsonResponse({ places: [] })]);
    restoreFetch = withGlobalFetch(notFound.fetchImpl);
    assert.deepEqual(await geocodePlace("Nowhere Land"), { status: "not_found" });
    assert.deepEqual(await geocodePlace("nowhere land"), { status: "not_found" });
    assert.equal(notFound.calls.length, 1);

    resetGeocodeStateForTests();
    let release: (() => void) | null = null;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let calls = 0;
    restoreFetch = withGlobalFetch((async () => {
      calls += 1;
      await gate;
      return jsonResponse({ places: [{ formattedAddress: "Alappuzha", location: { latitude: 9.5, longitude: 76.3 } }] });
    }) as typeof fetch);

    const a = geocodePlace("Alappuzha");
    const b = geocodePlace("alappuzha");
    await new Promise((resolve) => setTimeout(resolve, 20));
    (release as ((value: void) => void) | null)?.(undefined);
    const [ra, rb] = await Promise.all([a, b]);
    assert.equal(calls, 1);
    assert.deepEqual(ra, rb);
    if (ra.status === "found") assert.equal(ra.displayName, "Alappuzha");
  });

  it("live mode marks failures unavailable and applies a short cooldown without hammering the API", async () => {
    setEnv({ GOOGLE_PLACES_API_KEY: "AIza-key" });
    const failing = queuedFetch([jsonResponse({ message: "rate limit" }, 429), jsonResponse({ message: "again" }, 429)]);
    restoreFetch = withGlobalFetch(failing.fetchImpl);

    assert.deepEqual(await geocodePlace("First Place"), { status: "unavailable" });
    assert.deepEqual(await geocodePlace("Second Place"), { status: "unavailable" });
    assert.equal(failing.calls.length, 1, "cooldown should skip the second API call");
  });
});

describe("geocodeTripDays + routing helpers", () => {
  let restoreFetch: (() => void) | null = null;

  beforeEach(() => {
    clearAppEnv();
    resetGeocodeStateForTests();
  });

  afterEach(() => {
    restoreFetch?.();
    restoreFetch = null;
    resetGeocodeStateForTests();
    clearAppEnv();
  });

  it("mock-mode trip geocoding: every pin is approximate, spread by deterministic offsets, nothing skipped", async () => {
    restoreFetch = withGlobalFetch((async () => {
      throw new Error("mock geocoding must not touch the network");
    }) as typeof fetch);
    const input = sampleInput();
    const itinerary = generateMockItinerary(input);
    const result = await geocodeTripDays(itinerary.days, input.destination, "mock");
    const totalActivities = itinerary.days.reduce((sum, day) => sum + day.activities.length, 0);
    assert.equal(result.places.length, totalActivities);
    assert.equal(result.skippedPlaces.length, 0);
    assert.ok(result.places.every((place) => place.approximate === true));
  });

  it("live-mode trip geocoding queries `activity, destination`, keeps failures as skipped places, and can target one day", async () => {
    setEnv({ GOOGLE_PLACES_API_KEY: "AIza-key" });
    const days: TripDay[] = [
      {
        day: 1,
        title: "Tea day",
        summary: "Tea estates and hills",
        activities: [
          {
            name: "Tea Estate Walk",
            description: "Walk through the estate with a guide.",
            time: "09:00",
            duration: "2 hours",
            estimatedCost: 500,
            travelMethod: "cab",
            tip: "Wear grippy shoes",
          },
          {
            name: "Mystery Point",
            description: "An unverified viewpoint stop.",
            time: "14:00",
            duration: "1 hour",
            estimatedCost: 300,
            travelMethod: "cab",
            tip: "Carry water",
          },
        ],
      },
      {
        day: 2,
        title: "Lake day",
        summary: "Lake and market wander",
        activities: [
          {
            name: "Lake Boating",
            description: "Boat ride on the lake.",
            time: "10:00",
            duration: "1 hour",
            estimatedCost: 700,
            travelMethod: "walk",
            tip: "Go early",
          },
        ],
      },
    ];

    const queries: string[] = [];
    restoreFetch = withGlobalFetch((async (_input: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { textQuery?: string };
      const text = body.textQuery ?? "";
      queries.push(text);
      if (text.startsWith("mystery point")) return jsonResponse({ places: [] });
      const seed = text.length;
      return jsonResponse({
        places: [{ formattedAddress: `${text} (Google)`, location: { latitude: 10 + seed / 100, longitude: 77 + seed / 100 } }],
      });
    }) as typeof fetch);

    const dayTwoOnly = await geocodeTripDays(days, "Munnar", "gemini", 2);
    assert.equal(dayTwoOnly.places.length, 1);
    assert.deepEqual(queries, ["lake boating, munnar"]);

    const all = await geocodeTripDays(days, "Munnar", "gemini");
    assert.equal(all.places.length, 2);
    assert.equal(all.skippedPlaces.length, 1);
    assert.equal(all.skippedPlaces[0].name, "Mystery Point");
  });

  it("mergeDayGeocoding replaces only the regenerated day and keeps sort order", () => {
    const place = (day: number, activityIndex: number): Place => ({
      day,
      activityIndex,
      name: `P${day}-${activityIndex}`,
      query: "q",
      lat: 10,
      lon: 77,
      displayName: "d",
      approximate: false,
    });
    const merged = mergeDayGeocoding(
      [place(1, 0), place(2, 0), place(2, 1)],
      [{ day: 2, activityIndex: 0, name: "Old", reason: "Not found in map search" }],
      2,
      [place(2, 0)],
      [],
    );
    assert.deepEqual(
      merged.places.map((p) => p.name),
      ["P1-0", "P2-0"],
    );
    assert.deepEqual(merged.skippedPlaces, []);
  });

  it("buildRoutesForPlaces returns [] in mock mode and never routes approximate pins", async () => {
    const places: Place[] = [
      { day: 1, activityIndex: 0, name: "A", query: "q", lat: 10, lon: 77, displayName: "A", approximate: true },
      { day: 1, activityIndex: 1, name: "B", query: "q", lat: 10.1, lon: 77.1, displayName: "B", approximate: true },
    ];
    assert.deepEqual(await buildRoutesForPlaces(places), []);

    setEnv({ GOOGLE_PLACES_API_KEY: "AIza-key", NEXT_PUBLIC_MAPBOX_TOKEN: "pk.test" });
    assert.deepEqual(await buildRoutesForPlaces(places), []);

    const real: Place[] = places.map((place) => ({ ...place, approximate: false }));
    const routed = queuedFetch([
      jsonResponse({
        routes: [
          {
            geometry: {
              type: "LineString",
              coordinates: [
                [77, 10],
                [77.1, 10.1],
              ],
            },
          },
        ],
      }),
    ]);
    restoreFetch = withGlobalFetch(routed.fetchImpl);
    const routes = await buildRoutesForPlaces(real);
    assert.equal(routes.length, 1);
    assert.deepEqual(routes[0], {
      day: 1,
      provider: "mapbox",
      coordinates: [
        [10, 77],
        [10.1, 77.1],
      ],
    });
  });

  it("mergeDayRoutes replaces one day's route and sorts by day", () => {
    const r = (day: number, coordinates: Array<[number, number]>) => ({ day, coordinates, provider: "mapbox" as const });
    assert.deepEqual(
      mergeDayRoutes([r(1, [[1, 1]]), r(2, [[2, 2]])], 2, [r(2, [[3, 3]]), r(3, [[4, 4]])]),
      [r(1, [[1, 1]]), r(2, [[3, 3]]), r(3, [[4, 4]])],
    );
  });
});
