/**
 * Google Places API (New) client (server-only): forward text search for geocoding.
 */

const GOOGLE_PLACES_SEARCH_URL = "https://places.googleapis.com/v1/places:searchText";

export type GooglePlace = {
  lat: number;
  lon: number;
  displayName: string;
};

export type GooglePlacesResult =
  | { status: "found"; place: GooglePlace }
  | { status: "not_found" }
  | { status: "unavailable"; reason: string };

export async function googlePlacesGeocode(
  query: string,
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<GooglePlacesResult> {
  let response: Response;
  try {
    response = await fetchImpl(GOOGLE_PLACES_SEARCH_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "places.displayName,places.formattedAddress,places.location",
      },
      body: JSON.stringify({
        textQuery: query,
        maxResultCount: 1,
      }),
      signal: AbortSignal.timeout(7_000),
      cache: "no-store",
    });
  } catch (error) {
    return { status: "unavailable", reason: (error as Error).message };
  }

  if (!response.ok) {
    return { status: "unavailable", reason: `Google Places responded ${response.status}` };
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return { status: "unavailable", reason: "Google Places returned invalid JSON" };
  }

  const places = (payload as { places?: unknown })?.places;
  if (!Array.isArray(places) || places.length === 0) {
    return { status: "not_found" };
  }

  const hit = places[0] as {
    location?: { latitude?: unknown; longitude?: unknown };
    displayName?: { text?: unknown };
    formattedAddress?: unknown;
  };
  const lat = Number(hit?.location?.latitude);
  const lon = Number(hit?.location?.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return { status: "not_found" };
  }

  const displayName =
    (typeof hit.formattedAddress === "string" && hit.formattedAddress.trim()) ||
    (typeof hit.displayName?.text === "string" && hit.displayName.text.trim()) ||
    query;

  return { status: "found", place: { lat, lon, displayName } };
}
