import { generateItinerary, regenerateTripDay, AiGenerationError } from "./ai";
import { buildTripTitle, computeBudget } from "./budget";
import { countTripDays } from "./dates";
import { geocodeTripDays, mergeDayGeocoding } from "./geocode";
import { buildRoutesForPlaces, mergeDayRoutes } from "./routing";
import type { Trip, TripDay, TripEdit, TripInput, TripRoute, TripSource } from "./schemas";
import { createTrip, getTrip, updateTrip, type NewTripData, type TripPatch } from "./store";

/**
 * High-level trip operations shared by API routes.
 * Totals are always computed by computeBudget (in code), never taken from AI.
 */

export async function generateAndSaveTrip(uid: string, input: TripInput): Promise<Trip> {
  const { data, source } = await generateItinerary(input);

  // Geocode every activity on the server (cached + throttled).
  const { places, skippedPlaces } = await geocodeTripDays(data.days, input.destination, source);

  // Optional Geoapify road routes (live Geoapify geocoding only; [] otherwise).
  const routes = await buildRoutesForPlaces(places);

  const budget = computeBudget(data.budget, data.days, input.travellers, input.totalBudget);

  const newTrip: NewTripData = {
    title: buildTripTitle(input),
    source,
    summary: data.summary,
    input,
    days: data.days,
    aiBudget: data.budget,
    budget,
    places,
    skippedPlaces,
    routes: routes as TripRoute[],
  };

  return createTrip(uid, newTrip);
}

export async function regenerateDayForTrip(
  uid: string,
  tripId: string,
  dayNumber: number,
): Promise<{ trip: Trip; source: TripSource } | null> {
  const trip = await getTrip(uid, tripId);
  if (!trip) return null;

  if (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > trip.days.length) {
    throw new RangeError("That day does not exist in this trip.");
  }

  const { day, source } = await regenerateTripDay(trip.input, trip.days, dayNumber, trip.aiBudget);
  if (day.day !== dayNumber) {
    throw new AiGenerationError("invalid_response", `Expected day ${dayNumber}, got day ${day.day}.`);
  }

  // Only this day changes; every other day object is kept byte-for-byte.
  const days: TripDay[] = trip.days.map((existing) => (existing.day === dayNumber ? day : existing));

  // Replace only this day's map markers and road route.
  const dayGeocoded = await geocodeTripDays([day], trip.input.destination, source, dayNumber);
  const merged = mergeDayGeocoding(trip.places, trip.skippedPlaces, dayNumber, dayGeocoded.places, dayGeocoded.skippedPlaces);
  const dayRoutes = await buildRoutesForPlaces(dayGeocoded.places, [dayNumber]);

  // Recompute totals with the same code path as a fresh generation.
  const budget = computeBudget(trip.aiBudget, days, trip.input.travellers, trip.input.totalBudget);

  const updated = await updateTrip(uid, tripId, {
    days,
    places: merged.places,
    skippedPlaces: merged.skippedPlaces,
    routes: mergeDayRoutes(trip.routes ?? [], dayNumber, dayRoutes),
    budget,
  });
  if (!updated) return null;

  return { trip: updated, source };
}

export function buildEditedTripPatch(trip: Trip, edit: TripEdit): TripPatch {
  const input: TripInput = {
    ...trip.input,
    travellers: edit.travellers,
    totalBudget: edit.totalBudget,
  };
  return {
    title: edit.title,
    input,
    budget: computeBudget(trip.aiBudget, trip.days, edit.travellers, edit.totalBudget),
  };
}

/** User-facing message for failures while generating an itinerary with AI. */
export function describeAiFailure(error: AiGenerationError): string {
  if (error.kind === "invalid_response") {
    return "The AI returned an itinerary we could not use, even after a retry. Please try again in a moment.";
  }
  if (/responded (401|403)\b/.test(error.message)) {
    return "Your AI API key was rejected (401/403). Update GEMINI_API_KEY in .env.local with a valid Google AI Studio key (starts with AIza...) and restart the server.";
  }
  return "The AI service is temporarily unavailable or refused the request. Please try again in a moment.";
}

export function tripDayCount(input: Pick<TripInput, "startDate" | "endDate">): number {
  return countTripDays(input.startDate, input.endDate);
}
