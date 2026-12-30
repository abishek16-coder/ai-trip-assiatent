import { NextResponse } from "next/server";
import { jsonError, parseJsonBody } from "@/lib/api";
import { getRuntimeConfig } from "@/lib/env";
import {
  MOCK_SESSION_MAX_AGE_SECONDS,
  SESSION_COOKIE,
  createLiveSessionToken,
  hashPassword,
  mockCookieOptions,
} from "@/lib/session";
import { createPasswordUser, findUserByEmail } from "@/lib/store";

export async function POST(request: Request) {
  const config = getRuntimeConfig();
  if (config.mock) {
    return jsonError("Database authentication is not configured; use demo sign-in.", 400);
  }

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const body = (parsed.data ?? {}) as Record<string, unknown>;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (name.length < 2) return jsonError("Enter your name (at least 2 characters).", 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return jsonError("Enter a valid email address.", 400);
  if (password.length < 6) return jsonError("Password should be at least 6 characters.", 400);

  const existing = await findUserByEmail(email);
  if (existing) {
    return jsonError("An account with this email already exists. Try signing in instead.", 409);
  }

  const user = await createPasswordUser({
    email,
    name,
    passwordHash: hashPassword(password),
  });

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
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
  response.cookies.set(SESSION_COOKIE, token, mockCookieOptions(MOCK_SESSION_MAX_AGE_SECONDS));
  return response;
}
