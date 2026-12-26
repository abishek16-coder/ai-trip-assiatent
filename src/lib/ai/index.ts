import { countTripDays } from "../dates";
import { getRuntimeConfig } from "../env";
import type { AiBudget, AiTripResponse, TripDay, TripInput, TripSource } from "../schemas";
import { AiGenerationError, generateDayWithGemini, generateItineraryWithGemini } from "./gemini";
import { generateMockDay, generateMockItinerary } from "./mock";

export { AiGenerationError };

/**
 * Orchestrates itinerary generation across the real Gemini API and the
 * no-keys mock. Both paths return data in the same shape; the caller validates
 * nothing else and stores `source` to label mock plans in the UI.
 */

export async function generateItinerary(
  input: TripInput,
): Promise<{ data: AiTripResponse; source: TripSource }> {
  const config = getRuntimeConfig();
  if (config.aiMode === "mock" || !config.geminiApiKey || !config.aiModel) {
    return { data: generateMockItinerary(input), source: "mock" };
  }

  const data = await generateItineraryWithGemini(input, {
    apiKey: config.geminiApiKey,
    model: config.aiModel,
  });
  return { data, source: "gemini" };
}

export async function regenerateTripDay(
  input: TripInput,
  existingDays: TripDay[],
  dayNumber: number,
  existingBudget?: AiBudget,
): Promise<{ day: TripDay; source: TripSource }> {
  const config = getRuntimeConfig();
  if (config.aiMode === "mock" || !config.geminiApiKey || !config.aiModel) {
    const totalDays = countTripDays(input.startDate, input.endDate);
    const safeDay = Math.min(Math.max(1, dayNumber), Math.max(1, totalDays));
    // Vary the sample seed so regenerated days look different from the previous one.
    const variant = Math.floor(Date.now() % 100_000);
    return { day: generateMockDay(input, safeDay, existingDays, variant), source: "mock" };
  }

  const day = await generateDayWithGemini(input, existingDays, dayNumber, existingBudget, {
    apiKey: config.geminiApiKey,
    model: config.aiModel,
  });
  return { day, source: "gemini" };
}
