import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getRuntimeConfig } from "@/lib/env";
import { OAUTH_STATE_COOKIE, mockCookieOptions } from "@/lib/session";
import { safeNextPath } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const config = getRuntimeConfig();
  const url = new URL(request.url);
  const next = safeNextPath(url.searchParams.get("next"), "/trips");

  if (!config.googleOAuth) {
    return NextResponse.redirect(new URL("/login?error=google_not_configured", url.origin));
  }

  const nonce = randomBytes(16).toString("hex");
  const statePayload = Buffer.from(JSON.stringify({ nonce, next }), "utf8").toString("base64url");
  const redirectUri = `${config.appUrl}/auth/callback`;

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", config.googleOAuth.clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", statePayload);
  authUrl.searchParams.set("prompt", "select_account");

  const response = NextResponse.redirect(authUrl);
  response.cookies.set(OAUTH_STATE_COOKIE, nonce, mockCookieOptions(600));
  return response;
}
