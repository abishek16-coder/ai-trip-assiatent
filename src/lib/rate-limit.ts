import { getRuntimeConfig } from "./env";
import { sha256Hex } from "./ids";
import { consumeRateLimit } from "./store";

/**
 * Rate limits are enforced per signed-in user AND per client IP. Counters live
 * in Postgres via the consume_rate_limit function in live mode (so they work
 * across serverless instances) and in memory in mock mode.
 */

export const AI_RATE_LIMIT = { perUser: 20, perIp: 60, windowMs: 60 * 60 * 1000 } as const;
export const BOOKING_RATE_LIMIT = { perUser: 8, perIp: 15, windowMs: 60 * 60 * 1000 } as const;

export type RateLimitAction = "ai" | "booking";

export type RateLimitOutcome =
  | { ok: true }
  | { ok: false; retryAfterSeconds: number; message: string };

function formatWait(seconds: number): string {
  if (seconds >= 60) {
    const minutes = Math.ceil(seconds / 60);
    return `${minutes} minute${minutes === 1 ? "" : "s"}`;
  }
  return `${Math.max(1, seconds)} seconds`;
}

function bucketId(action: RateLimitAction, scope: "user" | "ip", id: string): string {
  return sha256Hex(`${action}:${scope}:${id}`);
}

export async function checkRateLimit(action: RateLimitAction, uid: string, ip: string): Promise<RateLimitOutcome> {
  const rule = action === "ai" ? AI_RATE_LIMIT : BOOKING_RATE_LIMIT;
  const checks: Array<{ key: string; limit: number }> = [
    { key: bucketId(action, "user", uid), limit: rule.perUser },
    { key: bucketId(action, "ip", ip), limit: rule.perIp },
  ];

  for (const check of checks) {
    try {
      const result = await consumeRateLimit(check.key, check.limit, rule.windowMs);
      if (!result.allowed) {
        return {
          ok: false,
          retryAfterSeconds: result.retryAfterSeconds,
          message:
            action === "ai"
              ? `You have made a lot of itinerary requests. Please try again in about ${formatWait(result.retryAfterSeconds)}.`
              : `You have sent several booking requests. Please try again in about ${formatWait(result.retryAfterSeconds)}.`,
        };
      }
    } catch (error) {
      // If the limiter backend is unavailable, do not lock travellers out.
      console.error(`[rate-limit] ${action} check failed (${getRuntimeConfig().mock ? "mock" : "database"}):`, error);
    }
  }

  return { ok: true };
}
