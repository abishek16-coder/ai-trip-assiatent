import { NextResponse } from "next/server";
import { jsonError, parseJsonBody, zodFieldErrors, firstZodMessage } from "@/lib/api";
import { getRuntimeConfig } from "@/lib/env";
import { mockSignInSchema } from "@/lib/schemas";
import {
  MOCK_SESSION_COOKIE,
  MOCK_SESSION_MAX_AGE_SECONDS,
  createMockSessionToken,
  mockCookieOptions,
  mockUid,
  nameFromEmailAddress,
} from "@/lib/session";

/**
 * Demo-mode sign-in / sign-out endpoint. This is NOT real authentication: it
 * only works when Supabase is not configured (mock mode). When Supabase is
 * live it refuses to sign anyone in and only clears the demo cookie.
 */
export async function POST(request: Request) {
  const parsedBody = await parseJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;
  const body = parsedBody.data;
  const action = body && typeof body === "object" ? (body as { action?: unknown }).action : undefined;

  if (action === "signout") {
    const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.set(MOCK_SESSION_COOKIE, "", { ...mockCookieOptions(0), maxAge: 0 });
    return response;
  }

  const config = getRuntimeConfig();
  if (!config.mock) {
    return jsonError("Demo sign-in is disabled because Supabase Authentication is configured.", 403);
  }

  const candidate = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const parsed = mockSignInSchema.safeParse({ email: candidate.email, name: candidate.name });
  if (!parsed.success) {
    return jsonError(firstZodMessage(parsed.error), 400, { fieldErrors: zodFieldErrors(parsed.error) });
  }

  const email = parsed.data.email;
  const name = parsed.data.name ?? nameFromEmailAddress(email);
  const user = { email, name };

  const response = NextResponse.json(
    { ok: true, user, uid: mockUid(email) },
    { headers: { "Cache-Control": "no-store" } },
  );
  response.cookies.set(
    MOCK_SESSION_COOKIE,
    createMockSessionToken(email, name),
    mockCookieOptions(MOCK_SESSION_MAX_AGE_SECONDS),
  );
  return response;
}
