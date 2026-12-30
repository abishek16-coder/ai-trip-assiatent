import type { TripRoute } from "../schemas";

/**
 * Mapbox Directions API client (server-only) for per-day driving routes.
 */

const MAPBOX_DIRECTIONS_URL = "https://api.mapbox.com/directions/v5/mapbox/driving";

export async function mapboxRoute(
  waypoints: Array<[number, number]>,
  accessToken: string,
  day: number,
  fetchImpl: typeof fetch = fetch,
): Promise<TripRoute | null> {
  if (waypoints.length < 2) return null;

  // Mapbox expects lon,lat;lon,lat (max 25 waypoints per request).
  const limited = waypoints.slice(0, 25);
  const coordsParam = limited.map(([lat, lon]) => `${lon},${lat}`).join(";");
  const url = `${MAPBOX_DIRECTIONS_URL}/${coordsParam}?geometries=geojson&overview=simplified&access_token=${encodeURIComponent(accessToken)}`;

  let response: Response;
  try {
    response = await fetchImpl(url, { signal: AbortSignal.timeout(8_000), cache: "no-store" });
  } catch (error) {
    console.warn(`[routing] Mapbox request failed for day ${day}:`, (error as Error).message);
    return null;
  }

  if (!response.ok) {
    console.warn(`[routing] Mapbox responded ${response.status} for day ${day}`);
    return null;
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    console.warn(`[routing] Mapbox returned invalid JSON for day ${day}`);
    return null;
  }

  const routes = (payload as { routes?: unknown })?.routes;
  const first = Array.isArray(routes) ? routes[0] : null;
  const coords = (first as { geometry?: { coordinates?: unknown } } | null)?.geometry?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) return null;

  const coordinates: Array<[number, number]> = [];
  for (const point of coords) {
    if (!Array.isArray(point) || point.length < 2) continue;
    const lon = Number(point[0]);
    const lat = Number(point[1]);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      coordinates.push([lat, lon]);
    }
  }
  if (coordinates.length < 2) return null;

  return { day, coordinates, provider: "mapbox" };
}
