import { getRuntimeConfig } from "./env";
import {
  MOCK_SESSION_COOKIE,
  SESSION_COOKIE,
  mockUid,
  readCookie,
  verifyLiveSessionToken,
  verifyMockSessionToken,
} from "./session";

export type AuthUser = {
  uid: string;
  email: string;
  name: string;
  picture: string | null;
  provider: "google" | "password" | "mock";
};

/**
 * Resolves the signed-in user for an API route:
 * - mock mode: signed HMAC session cookie (`rw_mock_session`) created by /api/auth/mock
 * - live mode: signed HMAC session cookie (`rw_session`) created by Google OAuth or /api/auth/login
 */
export async function getAuthUser(request: Request): Promise<AuthUser | null> {
  const config = getRuntimeConfig();
  const cookieHeader = request.headers.get("cookie");

  if (config.mock) {
    const token = readCookie(cookieHeader, MOCK_SESSION_COOKIE);
    const session = verifyMockSessionToken(token);
    if (!session) return null;
    return {
      uid: mockUid(session.email),
      email: session.email,
      name: session.name,
      picture: null,
      provider: "mock",
    };
  }

  const token = readCookie(cookieHeader, SESSION_COOKIE);
  const session = verifyLiveSessionToken(token);
  if (!session) return null;
  return {
    uid: session.uid,
    email: session.email,
    name: session.name,
    picture: session.picture,
    provider: session.provider,
  };
}
