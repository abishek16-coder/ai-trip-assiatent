import type { StyleSpecification } from "maplibre-gl";

/**
 * Client-safe map style selection (shared by the MapLibre component).
 *
 * - With NEXT_PUBLIC_MAPBOX_TOKEN set, MapLibre renders Mapbox Streets raster tiles.
 * - Without it (zero-key / mock mode), MapLibre renders OpenStreetMap raster tiles.
 */
export function mapboxTileUrl(accessToken: string): string {
  return `https://api.mapbox.com/styles/v1/mapbox/streets-v12/tiles/256/{z}/{x}/{y}@2x?access_token=${encodeURIComponent(accessToken)}`;
}

export const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export const MAPBOX_ATTRIBUTION =
  '&copy; <a href="https://www.mapbox.com/about/maps/">Mapbox</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

export function buildMapStyle(mapboxToken: string | null | undefined): StyleSpecification {
  const token = mapboxToken?.trim();
  if (token) {
    return {
      version: 8,
      sources: {
        mapbox: {
          type: "raster",
          tiles: [mapboxTileUrl(token)],
          tileSize: 256,
          maxzoom: 20,
          attribution: MAPBOX_ATTRIBUTION,
        },
      },
      layers: [{ id: "mapbox-tiles", type: "raster", source: "mapbox" }],
    };
  }
  return {
    version: 8,
    sources: {
      osm: {
        type: "raster",
        tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
        tileSize: 256,
        maxzoom: 19,
        attribution: OSM_ATTRIBUTION,
      },
    },
    layers: [{ id: "osm-tiles", type: "raster", source: "osm" }],
  };
}
