import { getAuthUser } from "@/lib/auth-server";
import { AiGenerationError } from "@/lib/ai";
import { firstZodMessage, getClientIp, jsonError, jsonOk, parseJsonBody, zodFieldErrors } from "@/lib/api";
import { checkRateLimit } from "@/lib/rate-limit";
import { tripInputSchema } from "@/lib/schemas";
import { describeAiFailure, generateAndSaveTrip } from "@/lib/trips-service";

// Geocoding + routing all stops can take a while on long trips (Geoapify allows 5 requests/second).
export const maxDuration = 120;

export async function POST(request: Request) {
  const user = await getAuthUser(request);
  if (!user) {
    return jsonError("Please sign in to generate and save a trip.", 401);
  }

  const parsedBody = await parseJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = tripInputSchema.safeParse(parsedBody.data);
  if (!parsed.success) {
    return jsonError(firstZodMessage(parsed.error), 400, { fieldErrors: zodFieldErrors(parsed.error) });
  }

  const limit = await checkRateLimit("ai", user.uid, getClientIp(request));
  if (!limit.ok) {
    return jsonError(limit.message, 429, { retryAfterSeconds: limit.retryAfterSeconds }, { "Retry-After": String(limit.retryAfterSeconds) });
  }

  try {
    const trip = await generateAndSaveTrip(user.uid, parsed.data);
    return jsonOk({ trip }, 201);
  } catch (error) {
    if (error instanceof AiGenerationError) {
      console.error("[api/generate-trip] AI generation failed:", error.message);
      return jsonError(describeAiFailure(error), 502, { code: "AI_GENERATION_FAILED" });
    }
    console.error("[api/generate-trip] Unexpected failure:", error);
    return jsonError("We could not generate your trip right now. Please try again in a moment.", 500);
  }
}
