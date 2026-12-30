import { z } from "zod";
import type { BudgetSummary, Place, SkippedPlace, Trip, TripDay, TripRoute, TripSource } from "./schemas";

/**
 * Read-only projection of a trip for public share links.
 * Deliberately excludes owner uid, trip id, start city, cuisine notes,
 * preferences, share token and anything else that could identify the traveller.
 */
export const publicTripSchema = z.object({
  title: z.string(),
  summary: z.string(),
  source: z.enum(["openrouter", "groq", "gemini", "mock"]),
  destination: z.string(),
  startDate: z.string(),
  endDate: z.string(),
  travellers: z.number().int(),
  days: z.array(z.unknown()),
  budget: z.unknown(),
  places: z.array(z.unknown()),
  skippedPlaces: z.array(z.unknown()),
  routes: z.array(z.unknown()).optional(),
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
  routes: TripRoute[];
  createdAt: string;
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Builds the public, read-only view of a trip for a share link.
 *
 * Strips everything that identifies the traveller or the saved record:
 * owner uid, trip id, starting city, cuisine notes, food/stay/transport/travel
 * preferences, share token and timestamps beyond `createdAt`.
 *
 * Budget notes are removed because AI-written notes can mention the starting
 * city. As defence in depth for live AI output, any remaining mention of the
 * starting city in free text is replaced with "your starting city" (skipped
 * when the destination itself contains the starting-city text).
 */
export function toPublicTrip(trip: Trip): PublicTrip {
  const startCity = trip.input.startCity.trim();
  const destination = trip.input.destination.trim();
  const scrubStartCity =
    startCity.length >= 2 && !destination.toLowerCase().includes(startCity.toLowerCase());
  const pattern = scrubStartCity ? new RegExp(escapeRegExp(startCity), "gi") : null;
  const scrub = (text: string) => (pattern ? text.replace(pattern, "your starting city") : text);

  return {
    title: scrub(trip.title),
    summary: scrub(trip.summary),
    source: trip.source,
    destination: trip.input.destination,
    startDate: trip.input.startDate,
    endDate: trip.input.endDate,
    travellers: trip.input.travellers,
    days: trip.days.map((day) => ({
      ...day,
      title: scrub(day.title),
      summary: scrub(day.summary),
      activities: day.activities.map((activity) => ({
        ...activity,
        name: scrub(activity.name),
        description: scrub(activity.description),
        travelMethod: scrub(activity.travelMethod),
        tip: scrub(activity.tip),
      })),
    })),
    budget: {
      ...trip.budget,
      lines: trip.budget.lines.map((line) => ({ ...line, note: "" })),
    },
    places: trip.places.map((place) => ({
      ...place,
      name: scrub(place.name),
      displayName: scrub(place.displayName),
    })),
    skippedPlaces: trip.skippedPlaces.map((place) => ({ ...place, name: scrub(place.name) })),
    routes: trip.routes ?? [],
    createdAt: trip.createdAt,
  };
}

export const SKIPPED_REASON_NOT_FOUND = "Not found in map search";
export const SKIPPED_REASON_UNAVAILABLE = "Geocoding service unavailable";

/** Summary sentence used in the UI when some stops could not be geocoded. */
export function describeSkippedPlaces(skipped: SkippedPlace[]): string | null {
  if (skipped.length === 0) return null;
  const unavailable = skipped.filter((place) => place.reason !== SKIPPED_REASON_NOT_FOUND).length;
  const notFound = skipped.length - unavailable;
  const parts: string[] = [];
  if (notFound > 0) parts.push(`${notFound} place${notFound === 1 ? "" : "s"} could not be found by the map search`);
  if (unavailable > 0)
    parts.push(
      `${unavailable} place${unavailable === 1 ? "" : "s"} could not be checked because the geocoding service was unavailable`,
    );
  return `${parts.join(" and ")} — ${skipped.length === 1 ? "it is" : "they are"} left off the map.`;
}
