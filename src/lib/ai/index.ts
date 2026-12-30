import { countTripDays } from "../dates";
import { getRuntimeConfig } from "../env";
import type { AiBudget, AiTripResponse, TripDay, TripInput, TripSource } from "../schemas";
import { generateMockDay, generateMockItinerary } from "./mock";
import { AiGenerationError, generateDayWithAi, generateItineraryWithAi } from "./service";

export { AiGenerationError };

/**
 * Orchestrates itinerary generation across the configured AI providers
 * (OpenRouter primary, Groq fallback) and the no-keys mock. Both paths return
 * data in the same shape; the caller stores `source` so the UI can show which
 * provider generated the plan (or label sample plans).
 */

export async function generateItinerary(
  input: TripInput,
): Promise<{ data: AiTripResponse; source: TripSource }> {
  const config = getRuntimeConfig();
  if (config.aiMode === "mock" || config.aiProviders.length === 0) {
    return { data: generateMockItinerary(input), source: "mock" };
  }

  try {
    const { data, provider } = await generateItineraryWithAi(input, config.aiProviders, { appUrl: config.appUrl });
    return { data, source: provider };
  } catch (error) {
    if (!(error instanceof AiGenerationError)) throw error;
    // A configured key can still be invalid, expired, rate-limited, or the
    // model can refuse/fail to return usable JSON. Don't dead-end the planner's
    // final step: fall back to the deterministic sample itinerary instead.
    console.warn("[ai] Live itinerary generation failed; using sample itinerary:", error.message);
    return { data: generateMockItinerary(input), source: "mock" };
  }
}

export async function regenerateTripDay(
  input: TripInput,
  existingDays: TripDay[],
  dayNumber: number,
  existingBudget?: AiBudget,
): Promise<{ day: TripDay; source: TripSource }> {
  const config = getRuntimeConfig();
  if (config.aiMode === "mock" || config.aiProviders.length === 0) {
    const totalDays = countTripDays(input.startDate, input.endDate);
    const safeDay = Math.min(Math.max(1, dayNumber), Math.max(1, totalDays));
    // Vary the sample seed so regenerated days look different from the previous one.
    const variant = Math.floor(Date.now() % 100_000);
    return { day: generateMockDay(input, safeDay, existingDays, variant), source: "mock" };
  }

  try {
    const { day, provider } = await generateDayWithAi(input, existingDays, dayNumber, existingBudget, config.aiProviders, {
      appUrl: config.appUrl,
    });
    return { day, source: provider };
  } catch (error) {
    if (!(error instanceof AiGenerationError)) throw error;
    console.warn("[ai] Live day regeneration failed; using sample day:", error.message);
    const totalDays = countTripDays(input.startDate, input.endDate);
    const safeDay = Math.min(Math.max(1, dayNumber), Math.max(1, totalDays));
    const variant = Math.floor(Date.now() % 100_000);
    return { day: generateMockDay(input, safeDay, existingDays, variant), source: "mock" };
  }
}
