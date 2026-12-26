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
