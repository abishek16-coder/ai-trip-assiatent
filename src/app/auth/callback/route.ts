import { NextResponse } from "next/server";
import { getRuntimeConfig } from "@/lib/env";
import {
  MOCK_SESSION_MAX_AGE_SECONDS,
  OAUTH_STATE_COOKIE,
  SESSION_COOKIE,
  createLiveSessionToken,
  mockCookieOptions,
  readCookie,
} from "@/lib/session";
import { upsertGoogleUser } from "@/lib/store";
import { safeNextPath } from "@/lib/utils";

export const dynamic = "force-dynamic";

/**
 * Google OAuth 2.0 callback. Exchanges the authorization code for tokens,
 * fetches the user profile, upserts the user in Neon Postgres, sets the
 * signed `rw_session` cookie, and redirects to `next`.
 */
export async function GET(request: Request) {
  const config = getRuntimeConfig();
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const rawState = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  if (oauthError) {
    return NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(oauthError)}`, url.origin));
  }

  if (!config.googleOAuth || config.mock) {
    return NextResponse.redirect(new URL("/login?error=google_not_configured", url.origin));
  }

  const cookieNonce = readCookie(request.headers.get("cookie"), OAUTH_STATE_COOKIE);
  let nextPath = "/trips";
  let stateNonce: string | null = null;
  if (rawState) {
    try {
      const parsed = JSON.parse(Buffer.from(rawState, "base64url").toString("utf8")) as {
        nonce?: string;
        next?: string;
      };
      stateNonce = typeof parsed.nonce === "string" ? parsed.nonce : null;
      nextPath = safeNextPath(parsed.next, "/trips");
    } catch {
      stateNonce = null;
    }
  }

  if (!code || !cookieNonce || !stateNonce || cookieNonce !== stateNonce) {
    return NextResponse.redirect(new URL("/login?error=auth_callback", url.origin));
  }

  try {
    const redirectUri = `${config.appUrl}/auth/callback`;
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: config.googleOAuth.clientId,
        client_secret: config.googleOAuth.clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
      cache: "no-store",
    });

    if (!tokenRes.ok) {
      console.warn("[auth/callback] Google token exchange failed:", tokenRes.status);
      return NextResponse.redirect(new URL("/login?error=auth_callback", url.origin));
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      return NextResponse.redirect(new URL("/login?error=auth_callback", url.origin));
    }

    const profileRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
      cache: "no-store",
    });
    if (!profileRes.ok) {
      return NextResponse.redirect(new URL("/login?error=auth_callback", url.origin));
    }

    const profile = (await profileRes.json()) as {
      email?: string;
      name?: string;
      picture?: string;
    };
    if (!profile.email) {
      return NextResponse.redirect(new URL("/login?error=auth_callback", url.origin));
    }

    const user = await upsertGoogleUser({
      email: profile.email,
      name: profile.name ?? profile.email.split("@")[0] ?? "Traveller",
      picture: profile.picture ?? null,
    });

    const sessionToken = createLiveSessionToken({
      uid: user.id,
      email: user.email,
      name: user.name,
      picture: user.picture,
      provider: "google",
    });

    const response = NextResponse.redirect(new URL(nextPath, url.origin));
    response.cookies.set(SESSION_COOKIE, sessionToken, mockCookieOptions(MOCK_SESSION_MAX_AGE_SECONDS));
    response.cookies.set(OAUTH_STATE_COOKIE, "", { ...mockCookieOptions(0), maxAge: 0 });
    return response;
  } catch (error) {
    console.error("[auth/callback] Unexpected failure:", error);
    return NextResponse.redirect(new URL("/login?error=auth_callback", url.origin));
  }
}
