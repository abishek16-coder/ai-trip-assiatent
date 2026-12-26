"use client";

import { useEffect, useMemo, useState } from "react";
import * as L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from "react-leaflet";
import { addDaysIso, formatDayDate } from "@/lib/dates";
import type { Place } from "@/lib/schemas";
import { formatInr } from "@/lib/utils";

export type TripMapInnerProps = {
  places: Place[];
  destination: string;
  startDate: string;
  /** Activities keyed as `${day}:${activityIndex}` for richer popups. */
  activityInfo?: Record<string, { time: string; cost: number }>;
};

/** Six distinguishable colours cycled by day number (work on light and dark map tiles). */
const DAY_COLORS = ["#1f6b5c", "#c2572b", "#b0851f", "#2f5fa3", "#8a3b6a", "#2c7f96"];

function dayColor(day: number): string {
  return DAY_COLORS[(day - 1) % DAY_COLORS.length];
}

function pinIcon(sequence: number, day: number, approximate: boolean): L.DivIcon {
  return L.divIcon({
    className: "roam-pin-wrapper",
    html: `<div class="roam-pin${approximate ? " roam-pin-approx" : ""}" data-testid="map-pin" data-day="${day}" data-seq="${sequence}" style="background:${dayColor(day)}">${sequence}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  });
}

/** Fits the visible stops whenever the day filter or the stops change. */
function FitBounds({ points }: { points: Array<[number, number]> }) {
  const map = useMap();

  useEffect(() => {
    if (points.length === 0) return;
    const timer = window.setTimeout(() => {
      map.invalidateSize();
      if (points.length === 1) {
        map.setView(points[0], 13, { animate: false });
        return;
      }
      const bounds = L.latLngBounds(points.map(([lat, lon]) => L.latLng(lat, lon)));
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14, animate: false });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [map, points]);

  return null;
}

/**
 * Leaflet + OpenStreetMap map (client only, loaded with `ssr: false`).
 * - Numbered pins in visiting order for each day.
 * - A dashed straight line joins each day's stops; it is NOT a road or route.
 * - Day filter buttons show one day at a time or everything.
 */
export function TripMapInner({ places, destination, startDate, activityInfo }: TripMapInnerProps) {
  const [activeDay, setActiveDay] = useState<"all" | number>("all");

  const daysWithPlaces = useMemo(
    () => [...new Set(places.map((place) => place.day))].sort((a, b) => a - b),
    [places],
  );
  const effectiveDay: "all" | number =
    activeDay === "all" || daysWithPlaces.includes(activeDay) ? activeDay : "all";

  const visible = useMemo(
    () =>
      (effectiveDay === "all" ? places : places.filter((place) => place.day === effectiveDay))
        .slice()
        .sort((a, b) => a.day - b.day || a.activityIndex - b.activityIndex),
    [places, effectiveDay],
  );

  // Sequence numbers restart at 1 each day (they match the order in the itinerary).
  const pins = useMemo(() => {
    const counters = new Map<number, number>();
    return visible.map((place) => {
      const sequence = (counters.get(place.day) ?? 0) + 1;
      counters.set(place.day, sequence);
      return { place, sequence };
    });
  }, [visible]);

  const lines = useMemo(() => {
    const byDay = new Map<number, Array<[number, number]>>();
    for (const pin of pins) {
      const list = byDay.get(pin.place.day) ?? [];
      list.push([pin.place.lat, pin.place.lon]);
      byDay.set(pin.place.day, list);
    }
    return [...byDay.entries()]
      .filter(([, points]) => points.length >= 2)
      .map(([day, points]) => ({ day, points }));
  }, [pins]);

  const points = useMemo<Array<[number, number]>>(
    () => pins.map(({ place }) => [place.lat, place.lon]),
    [pins],
  );

  const first = places[0];
  const initialCenter: [number, number] = first ? [first.lat, first.lon] : [20.5937, 78.9629];

  return (
    <div data-testid="trip-map">
      {/* Day filter */}
      <div
        className="flex flex-wrap items-center gap-2 border-b border-border/70 bg-card px-4 py-3 sm:px-5 print:hidden"
        role="group"
        aria-label="Show map stops for"
      >
        <button
          type="button"
          onClick={() => setActiveDay("all")}
          aria-pressed={effectiveDay === "all"}
          data-testid="map-day-filter-all"
          className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${
            effectiveDay === "all"
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-background text-foreground hover:bg-muted"
          }`}
        >
          All days · {places.length} stop{places.length === 1 ? "" : "s"}
        </button>
        {daysWithPlaces.map((day) => {
          const active = effectiveDay === day;
          return (
            <button
              key={day}
              type="button"
              onClick={() => setActiveDay(day)}
              aria-pressed={active}
              data-testid={`map-day-filter-${day}`}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background text-foreground hover:bg-muted"
              }`}
            >
              <span
                className="size-2 rounded-full"
                style={{ background: active ? "currentColor" : dayColor(day) }}
                aria-hidden="true"
              />
              Day {day}
              <span className={`hidden font-normal sm:inline ${active ? "opacity-85" : "text-muted-foreground"}`}>
                · {formatDayDate(addDaysIso(startDate, day - 1))}
              </span>
            </button>
          );
        })}
      </div>

      {/* Map canvas */}
      <div className="relative h-[380px] w-full sm:h-[460px]" data-testid="trip-map-canvas">
        <MapContainer
          center={initialCenter}
          zoom={11}
          scrollWheelZoom={false}
          className="h-full w-full"
          aria-label={`Map of stops in ${destination}`}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            maxZoom={19}
          />

          {lines.map(({ day, points: linePoints }) => (
            <Polyline
              key={`line-${day}`}
              positions={linePoints}
              pathOptions={{
                color: dayColor(day),
                weight: effectiveDay === "all" ? 2.5 : 3.5,
                opacity: 0.9,
                dashArray: "6 8",
                lineCap: "round",
              }}
            />
          ))}

          {pins.map(({ place, sequence }) => {
            const info = activityInfo?.[`${place.day}:${place.activityIndex}`];
            return (
              <Marker
                key={`${place.day}-${place.activityIndex}`}
                position={[place.lat, place.lon]}
                icon={pinIcon(sequence, place.day, place.approximate)}
                zIndexOffset={sequence * 10}
              >
                <Popup>
                  <div className="min-w-44 max-w-60">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Day {place.day} · stop {sequence}
                      {info ? ` · ${info.time}` : ""}
                    </p>
                    <p className="mt-1 text-sm font-semibold leading-snug text-foreground">{place.name}</p>
                    {info && info.cost > 0 ? (
                      <p className="mt-1 text-xs text-muted-foreground">≈ {formatInr(info.cost)} estimated for the group</p>
                    ) : null}
                    <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                      {place.approximate
                        ? `Illustrative pin near ${destination} for this sample plan — not an exact address.`
                        : place.displayName}
                    </p>
                  </div>
                </Popup>
              </Marker>
            );
          })}

          <FitBounds points={points} />
        </MapContainer>
      </div>

      <p className="sr-only" aria-live="polite">
        Showing {pins.length} stop{pins.length === 1 ? "" : "s"}
        {effectiveDay === "all" ? " across all days" : ` on day ${effectiveDay}`}.
      </p>

      {/* Tiny colour key (useful when viewing all days together) */}
      {effectiveDay === "all" && daysWithPlaces.length > 1 ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border/70 bg-card px-4 py-2.5 text-[11px] text-muted-foreground sm:px-5">
          <span className="font-medium text-foreground">Days:</span>
          {daysWithPlaces.map((day) => (
            <span key={day} className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full" style={{ background: dayColor(day) }} aria-hidden="true" />
              Day {day}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
