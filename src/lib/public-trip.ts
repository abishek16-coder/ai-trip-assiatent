import { z } from "zod";
import type { BudgetSummary, Place, SkippedPlace, Trip, TripDay, TripSource } from "./schemas";

/**
 * Read-only projection of a trip for public share links.
 * Deliberately excludes owner uid, trip id, start city, cuisine notes,
 * preferences, share token and anything else that could identify the traveller.
 */
export const publicTripSchema = z.object({
  title: z.string(),
  summary: z.string(),
  source: z.enum(["gemini", "mock"]),
  destination: z.string(),
  startDate: z.string(),
  endDate: z.string(),
  travellers: z.number().int(),
  days: z.array(z.unknown()),
  budget: z.unknown(),
  places: z.array(z.unknown()),
  skippedPlaces: z.array(z.unknown()),
  createdAt: z.string(),
});

export type PublicTrip = {
  title: string;
  summary: string;
  source: TripSource;
  destination: string;
  startDate: string;
  endDate: string;
  travellers: number;
  days: TripDay[];
  budget: BudgetSummary;
  places: Place[];
  skippedPlaces: SkippedPlace[];
  createdAt: string;
};

export function toPublicTrip(trip: Trip): PublicTrip {
  return {
    title: trip.title,
    summary: trip.summary,
    source: trip.source,
    destination: trip.input.destination,
    startDate: trip.input.startDate,
    endDate: trip.input.endDate,
    travellers: trip.input.travellers,
    days: trip.days,
    budget: trip.budget,
    places: trip.places,
    skippedPlaces: trip.skippedPlaces,
    createdAt: trip.createdAt,
  };
}

export const SKIPPED_REASON_NOT_FOUND = "Not found on OpenStreetMap";
export const SKIPPED_REASON_UNAVAILABLE = "Geocoding service unavailable";

/** Summary sentence used in the UI when some stops could not be geocoded. */
export function describeSkippedPlaces(skipped: SkippedPlace[]): string | null {
  if (skipped.length === 0) return null;
  const unavailable = skipped.filter((place) => place.reason !== SKIPPED_REASON_NOT_FOUND).length;
  const notFound = skipped.length - unavailable;
  const parts: string[] = [];
  if (notFound > 0) parts.push(`${notFound} place${notFound === 1 ? "" : "s"} could not be found on OpenStreetMap`);
  if (unavailable > 0)
    parts.push(
      `${unavailable} place${unavailable === 1 ? "" : "s"} could not be checked because the geocoding service was unavailable`,
    );
  return `${parts.join(" and ")} — ${skipped.length === 1 ? "it is" : "they are"} left off the map.`;
}
