import { GoogleGenAI } from "@google/genai";
import type { ZodSafeParseResult } from "zod";
import { countTripDays } from "../dates";
import {
  aiTripResponseSchema,
  regeneratedDayResponseSchema,
  type AiBudget,
  type AiTripResponse,
  type RegeneratedDayResponse,
  type TripDay,
  type TripInput,
} from "../schemas";
import { buildDayJsonSchema, buildTripJsonSchema } from "./json-schemas";
import { buildRegenerateDayPrompt, buildTripPrompt } from "./prompts";

/**
 * Gemini integration using the official @google/genai SDK. The model name
 * always comes from GEMINI_MODEL via the caller. Responses are requested as
 * JSON, parsed, and validated with Zod. An invalid (or failed) response is
 * retried exactly once before throwing a typed error for a friendly message.
 */

export type AiErrorKind = "invalid_response" | "provider_error";

export class AiGenerationError extends Error {
  readonly kind: AiErrorKind;
  readonly attempts: number;

  constructor(kind: AiErrorKind, message: string, attempts = 2) {
    super(message);
    this.name = "AiGenerationError";
    this.kind = kind;
    this.attempts = attempts;
  }
}

export type GeminiOptions = {
  apiKey: string;
  model: string;
};

const MAX_ATTEMPTS = 2; // first try + one retry
const AI_TIMEOUT_MS = 90_000;

let cachedClient: { apiKey: string; client: GoogleGenAI } | null = null;

function getClient(apiKey: string): GoogleGenAI {
  if (!cachedClient || cachedClient.apiKey !== apiKey) {
    cachedClient = {
      apiKey,
      client: new GoogleGenAI({ apiKey, httpOptions: { timeout: AI_TIMEOUT_MS } }),
    };
  }
  return cachedClient.client;
}

type ValidatedCall<T> = {
  apiKey: string;
  model: string;
  prompt: string;
  responseJsonSchema: Record<string, unknown>;
  validate: (raw: unknown) => ZodSafeParseResult<T>;
  label: string;
};

async function generateValidated<T>(params: ValidatedCall<T>): Promise<T> {
  let lastKind: AiErrorKind = "provider_error";
  let lastDetail = "";

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await getClient(params.apiKey).models.generateContent({
        model: params.model,
        contents: params.prompt,
        config: {
          responseMimeType: "application/json",
          responseJsonSchema: params.responseJsonSchema,
          temperature: 0.75,
          maxOutputTokens: 16384,
        },
      });

      const text = response.text;
      if (!text) {
        lastKind = "invalid_response";
        lastDetail = "empty response text";
        console.error(`[ai] ${params.label}: empty response (attempt ${attempt}/${MAX_ATTEMPTS})`);
        continue;
      }

      let raw: unknown;
      try {
        raw = JSON.parse(text) as unknown;
      } catch (error) {
        lastKind = "invalid_response";
        lastDetail = `JSON.parse failed: ${(error as Error).message}`;
        console.error(`[ai] ${params.label}: invalid JSON (attempt ${attempt}/${MAX_ATTEMPTS}):`, lastDetail);
        continue;
      }

      const parsed = params.validate(raw);
      if (parsed.success) return parsed.data;

      lastKind = "invalid_response";
      lastDetail = parsed.error.issues
        .slice(0, 5)
        .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
        .join(" | ");
      console.error(
        `[ai] ${params.label}: Zod validation failed (attempt ${attempt}/${MAX_ATTEMPTS}):`,
        lastDetail,
      );
    } catch (error) {
      lastKind = "provider_error";
      lastDetail = (error as Error)?.message?.slice(0, 300) ?? "unknown error";
      console.error(
        `[ai] ${params.label}: Gemini request failed (attempt ${attempt}/${MAX_ATTEMPTS}):`,
        lastDetail,
      );
    }
  }

  throw new AiGenerationError(
    lastKind,
    lastKind === "invalid_response"
      ? `The AI response failed validation after ${MAX_ATTEMPTS} attempts (${lastDetail}).`
      : `The AI request failed after ${MAX_ATTEMPTS} attempts (${lastDetail}).`,
  );
}

export async function generateItineraryWithGemini(input: TripInput, options: GeminiOptions): Promise<AiTripResponse> {
  const expectedDays = countTripDays(input.startDate, input.endDate);
  const schema = aiTripResponseSchema.refine((value) => value.days.length === expectedDays, {
    path: ["days"],
    message: `Return exactly ${expectedDays} day object(s)`,
  });

  return generateValidated<AiTripResponse>({
    apiKey: options.apiKey,
    model: options.model,
    prompt: buildTripPrompt(input),
    responseJsonSchema: buildTripJsonSchema(expectedDays),
    validate: (raw) => schema.safeParse(raw),
    label: `itinerary ${input.destination} (${expectedDays}d)`,
  });
}

export async function generateDayWithGemini(
  input: TripInput,
  existingDays: TripDay[],
  dayNumber: number,
  existingBudget: AiBudget | undefined,
  options: GeminiOptions,
): Promise<TripDay> {
  const schema = regeneratedDayResponseSchema.refine((value) => value.day.day === dayNumber, {
    path: ["day", "day"],
    message: `day.day must be ${dayNumber}`,
  });

  const result = await generateValidated<RegeneratedDayResponse>({
    apiKey: options.apiKey,
    model: options.model,
    prompt: buildRegenerateDayPrompt(input, existingDays, dayNumber, existingBudget),
    responseJsonSchema: buildDayJsonSchema(),
    validate: (raw) => schema.safeParse(raw),
    label: `regenerate day ${dayNumber} for ${input.destination}`,
  });

  return result.day;
}
