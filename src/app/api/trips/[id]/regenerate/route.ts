import { AiGenerationError } from "@/lib/ai";
import { firstZodMessage, getClientIp, jsonError, jsonOk, parseJsonBody, zodFieldErrors } from "@/lib/api";
import { getAuthUser } from "@/lib/auth-server";
import { checkRateLimit } from "@/lib/rate-limit";
import { regenerateDayRequestSchema } from "@/lib/schemas";
import { describeAiFailure, regenerateDayForTrip } from "@/lib/trips-service";

export const maxDuration = 90;

type RouteContext = { params: Promise<{ id: string }> };

/** Regenerates ONE day of a saved trip and leaves every other day unchanged. */
export async function POST(request: Request, { params }: RouteContext) {
  const user = await getAuthUser(request);
  if (!user) return jsonError("Please sign in to regenerate a day.", 401);
  const { id } = await params;

  const parsedBody = await parseJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = regenerateDayRequestSchema.safeParse(parsedBody.data);
  if (!parsed.success) {
    return jsonError(firstZodMessage(parsed.error), 400, { fieldErrors: zodFieldErrors(parsed.error) });
  }

  const limit = await checkRateLimit("ai", user.uid, getClientIp(request));
  if (!limit.ok) {
    return jsonError(limit.message, 429, { retryAfterSeconds: limit.retryAfterSeconds }, { "Retry-After": String(limit.retryAfterSeconds) });
  }

  try {
    const result = await regenerateDayForTrip(user.uid, id, parsed.data.day);
    if (!result) return jsonError("Trip not found.", 404);
    return jsonOk({ trip: result.trip, day: parsed.data.day, source: result.source });
  } catch (error) {
    if (error instanceof RangeError) {
      return jsonError(error.message, 400);
    }
    if (error instanceof AiGenerationError) {
      console.error("[api/trips/:id/regenerate] AI generation failed:", error.message);
      return jsonError(describeAiFailure(error), 502, { code: "AI_GENERATION_FAILED" });
    }
    console.error("[api/trips/:id/regenerate] Unexpected failure:", error);
    return jsonError("Could not regenerate that day right now. Please try again in a moment.", 500);
  }
}
