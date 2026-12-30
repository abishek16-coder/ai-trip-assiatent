/** Shared helpers for the node:test unit suite (run with `npm run test:unit`). */

import type { Booking, Trip, TripInput } from "../../src/lib/schemas";

export const TRACKED_ENV_KEYS = [
  "MOCK_MODE",
  "MOCK_EMAIL_FAIL",
  "NEXT_PUBLIC_APP_URL",
  "DATABASE_URL",
  "AUTH_SECRET",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "GEMINI_API_KEY",
  "GEMINI_MODEL",
  "GEMINI_BASE_URL",
  "OPENROUTER_API_KEY",
  "OPENROUTER_MODEL",
  "OPENROUTER_BASE_URL",
  "GROQ_API_KEY",
  "GROQ_MODEL",
  "GROQ_BASE_URL",
  "GOOGLE_PLACES_API_KEY",
  "NEXT_PUBLIC_MAPBOX_TOKEN",
  "GMAIL_USER",
  "GMAIL_APP_PASSWORD",
  "OWNER_EMAIL",
] as const;

/** Removes any Roamwise-related variables so each test starts from zero keys. */
export function clearAppEnv(): void {
  for (const key of TRACKED_ENV_KEYS) delete process.env[key];
}

export function setEnv(values: Partial<Record<(typeof TRACKED_ENV_KEYS)[number], string>>): void {
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** A valid 4-day trip input (Jan 10–13, 2027) used across unit tests. */
export function sampleInput(): TripInput {
  return {
    startCity: "Mumbai",
    destination: "Munnar",
    startDate: "2027-01-10",
    endDate: "2027-01-13",
    travellers: 2,
    totalBudget: 60000,
    travelType: "leisure",
    interests: ["nature", "food"],
    foodPreference: "vegetarian",
    cuisineNotes: "",
    stayPreference: "midrange_hotel",
    transportPreference: "cab",
  };
}

/**
 * Builds a real, schema-valid Trip + Booking pair from the deterministic mock
 * generator + computeBudget so mailer/store tests exercise realistic data.
 */
export async function sampleTripAndBooking(): Promise<{ trip: Trip; booking: Booking }> {
  const { generateMockItinerary } = await import("../../src/lib/ai/mock");
  const { buildTripTitle, computeBudget } = await import("../../src/lib/budget");
  const { tripSchema, bookingSchema } = await import("../../src/lib/schemas");
  const input = sampleInput();
  const ai = generateMockItinerary(input);
  const now = "2027-01-02T10:00:00.000Z";
  const trip = tripSchema.parse({
    id: "trip_01234567",
    ownerUid: "user_01234567",
    title: buildTripTitle(input),
    createdAt: now,
    updatedAt: now,
    source: "mock",
    summary: ai.summary,
    input,
    days: ai.days,
    aiBudget: ai.budget,
    budget: computeBudget(ai.budget, ai.days, input.travellers, input.totalBudget),
    places: [],
    skippedPlaces: [],
    routes: [],
    shareToken: null,
    shareCreatedAt: null,
  });
  const booking = bookingSchema.parse({
    id: "booking_01234567",
    referenceId: "RW-TESTREF1",
    tripId: trip.id,
    uid: trip.ownerUid,
    name: "Asha <Tester>",
    phone: "+91 98765 43210",
    email: "asha@example.com",
    travellers: 2,
    preferredDates: "Second week of January",
    notes: "Vegetarian meals only <please>",
    consent: true,
    status: "new",
    emailStatus: "pending",
    emailError: null,
    createdAt: now,
    updatedAt: now,
  });
  return { trip, booking };
}

export type FetchCall = { url: string; init: RequestInit | undefined };

/** A fetch stub that records calls and returns queued responses (throws if the queue runs out). */
export function queuedFetch(responses: Array<Response | Error | ((url: string, init?: RequestInit) => Response)>): {
  fetchImpl: typeof fetch;
  calls: FetchCall[];
} {
  const calls: FetchCall[] = [];
  const queue = [...responses];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    calls.push({ url, init });
    const next = queue.shift();
    if (!next) throw new Error(`Unexpected fetch call: ${url}`);
    if (next instanceof Error) throw next;
    if (typeof next === "function") return next(url, init);
    return next;
  }) as typeof fetch;
  return { fetchImpl, calls };
}
