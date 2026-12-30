import { NextResponse } from "next/server";
import { jsonError, parseJsonBody } from "@/lib/api";
import { getRuntimeConfig } from "@/lib/env";
import {
  MOCK_SESSION_MAX_AGE_SECONDS,
  SESSION_COOKIE,
  createLiveSessionToken,
  mockCookieOptions,
  verifyPassword,
} from "@/lib/session";
import { findUserByEmail } from "@/lib/store";

export async function POST(request: Request) {
  const config = getRuntimeConfig();
  if (config.mock) {
    return jsonError("Database authentication is not configured; use demo sign-in.", 400);
  }

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const body = (parsed.data ?? {}) as Record<string, unknown>;
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !password) {
    return jsonError("Enter your email address and password.", 400);
  }

  const user = await findUserByEmail(email);
  if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
    return jsonError("Incorrect email or password.", 401);
  }

  const token = createLiveSessionToken({
    uid: user.id,
    email: user.email,
    name: user.name,
    picture: user.picture,
    provider: "password",
  });

  const response = NextResponse.json(
    {
      user: {
        uid: user.id,
        email: user.email,
        name: user.name,
        picture: user.picture,
        provider: "password",
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
  response.cookies.set(SESSION_COOKIE, token, mockCookieOptions(MOCK_SESSION_MAX_AGE_SECONDS));
  return response;
}
