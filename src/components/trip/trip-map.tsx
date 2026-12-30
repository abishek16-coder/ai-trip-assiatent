"use client";

import dynamic from "next/dynamic";
import { Map as MapIcon, MapPin, MapPinOff } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { describeSkippedPlaces } from "@/lib/public-trip";
import type { Place, SkippedPlace, TripRoute, TripSource } from "@/lib/schemas";

const TripMapInner = dynamic(() => import("./trip-map-inner").then((module) => module.TripMapInner), {
  ssr: false,
  loading: () => (
    <div
      className="map-grid flex h-[380px] w-full flex-col items-center justify-center gap-2 text-sm text-muted-foreground sm:h-[460px]"
      role="status"
    >
      <MapIcon className="size-6 animate-pulse text-primary" aria-hidden="true" />
      Loading the map…
    </div>
  ),
});

export type TripMapProps = {
  places: Place[];
  skippedPlaces: SkippedPlace[];
  routes?: TripRoute[];
  destination: string;
  startDate: string;
  source: TripSource;
  /** Optional `${day}:${activityIndex}` → time/cost, used to enrich marker popups. */
  activityInfo?: Record<string, { time: string; cost: number }>;
  title?: string;
};

/**
 * Map card shared by the owner's trip page and the read-only share page.
 * The MapLibre bundle is only downloaded in the browser (`ssr: false`).
 */
export function TripMap({
  places,
  skippedPlaces,
  routes = [],
  destination,
  startDate,
  source,
  activityInfo,
  title,
}: TripMapProps) {
  const skippedNote = describeSkippedPlaces(skippedPlaces);
  const approximateCount = places.filter((place) => place.approximate).length;
  const hasRoutes = routes.length > 0;

  return (
    <Card className="gap-0 overflow-hidden rounded-2xl border border-border py-0 paper-shadow print:hidden" data-testid="trip-map-card">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 border-b border-border/70 px-5 py-4">
        <CardTitle className="flex items-center gap-2 font-heading text-lg font-semibold">
          <span className="flex size-8 items-center justify-center rounded-full border border-border bg-background text-primary">
            <MapIcon className="size-4" aria-hidden="true" />
          </span>
          {title ?? "Map of your stops"}
        </CardTitle>
        <Badge variant="secondary" className="h-auto px-2.5 py-1 text-xs font-medium">
          {places.length} of {places.length + skippedPlaces.length} stop
          {places.length + skippedPlaces.length === 1 ? "" : "s"} on the map
        </Badge>
      </CardHeader>

      <CardContent className="p-0">
        {places.length > 0 ? (
          <>
            <TripMapInner
              places={places}
              routes={routes}
              destination={destination}
              startDate={startDate}
              activityInfo={activityInfo}
            />

            <div
              className="flex flex-col gap-2 border-t border-border/70 bg-muted/40 px-5 py-3.5 text-xs leading-relaxed text-muted-foreground"
              data-testid="map-legend"
            >
              <p className="flex items-start gap-2">
                <span
                  className="mt-1.5 inline-block h-0 w-7 shrink-0 border-t-2 border-dashed border-accent"
                  aria-hidden="true"
                />
                <span>
                  <span className="font-medium text-foreground">Dashed lines join the stops of each day in visiting order.</span>{" "}
                  They are straight lines to show sequence only — <span className="font-medium text-foreground">not actual roads,
                  walking routes or travel times</span>. Numbers on the pins restart at 1 for each day.
                </span>
              </p>
              {approximateCount > 0 ? (
                <p className="flex items-start gap-2">
                  <MapPin className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span>
                    {approximateCount} pin{approximateCount === 1 ? " is" : "s are"} placed at illustrative offsets
                    around {destination} because exact coordinates were not geocoded. They show roughly where stops
                    cluster, not exact addresses.
                  </span>
                </p>
              ) : null}
              {hasRoutes ? (
                <p className="flex items-start gap-2">
                  <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    <span className="font-medium text-foreground">Solid route lines</span> come from Geoapify routing
                    as driving estimates between stops — check local directions and timings before travelling.
                  </span>
                </p>
              ) : null}
              {source !== "mock" ? (
                <p className="flex items-start gap-2">
                  <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Locations come from Geoapify place-search results and may point to the neighbourhood or landmark
                    rather than the exact entrance. Always confirm with the venue.
                  </span>
                </p>
              ) : null}
            </div>
          </>
        ) : (
          <div
            className="map-grid flex min-h-56 flex-col items-center justify-center gap-2 px-5 py-10 text-center"
            data-testid="map-empty"
          >
            <span className="flex size-12 items-center justify-center rounded-full bg-background/80 text-muted-foreground ring-1 ring-border">
              <MapPinOff className="size-5" aria-hidden="true" />
            </span>
            <p className="font-medium text-foreground">No places could be plotted for this trip</p>
            <p className="max-w-md text-xs leading-relaxed text-muted-foreground">
              The geocoding lookup did not return coordinates for any stop, so the map is hidden rather than showing
              invented locations.
            </p>
          </div>
        )}

        {skippedNote ? (
          <div
            className="border-t border-accent/40 bg-amber-soft/50 px-5 py-3.5 text-xs leading-relaxed text-foreground"
            data-testid="map-skipped-notice"
          >
            <p className="flex items-start gap-2 font-medium">
              <MapPinOff className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <span>{skippedNote}</span>
            </p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {skippedPlaces.map((place) => (
                <li
                  key={`${place.day}-${place.activityIndex}`}
                  className="rounded-full border border-current/20 bg-background/50 px-2.5 py-0.5 text-[11px]"
                  title={place.reason}
                >
                  Day {place.day}: {place.name}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
