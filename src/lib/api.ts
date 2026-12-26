import { NextResponse } from "next/server";
import { getRuntimeConfig } from "./env";

/**
 * Request/response helpers shared by API route handlers.
 */

export const NO_STORE_HEADERS: Record<string, string> = { "Cache-Control": "no-store" };

export function jsonOk<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, { status, headers: NO_STORE_HEADERS });
}

export function jsonError(
  message: string,
  status: number,
  extra?: Record<string, unknown>,
  headers?: Record<string, string>,
): NextResponse {
  return NextResponse.json(
    { error: message, ...extra },
    { status, headers: { ...NO_STORE_HEADERS, ...(headers ?? {}) } },
  );
}

export type ParsedBody = { ok: true; data: unknown } | { ok: false; response: NextResponse };

/** Reads a JSON body without throwing on malformed input or oversized payloads. */
export async function parseJsonBody(request: Request, maxBytes = 64 * 1024): Promise<ParsedBody> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return { ok: false, response: jsonError("Expected a JSON request body.", 415) };
  }
  const text = await request.text();
  if (text.length > maxBytes) {
    return { ok: false, response: jsonError("Request body is too large.", 413) };
  }
  if (!text.trim()) {
    return { ok: false, response: jsonError("Request body is empty.", 400) };
  }
  try {
    return { ok: true, data: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, response: jsonError("Request body is not valid JSON.", 400) };
  }
}

export { firstZodMessage, zodFieldErrors } from "./zod-errors";

/**
 * Canonical public origin used in share links. Prefers a non-local
 * NEXT_PUBLIC_APP_URL (set it to your Vercel domain); otherwise derives the
 * origin from the incoming request headers.
 */
export function getPublicOrigin(request: Request): string {
  const { appUrl } = getRuntimeConfig();
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || request.headers.get("host")?.trim();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const isLocalHost = !host || /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host);
  const proto = forwardedProto || (isLocalHost ? "http" : "https");
  const requestOrigin = host ? `${proto}://${host}` : new URL(request.url).origin;
  const appIsLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(appUrl);
  return (appIsLocal ? requestOrigin : appUrl).replace(/\/+$/, "");
}

/** Best-effort client IP from proxy headers (Vercel sets x-forwarded-for). */
export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}
