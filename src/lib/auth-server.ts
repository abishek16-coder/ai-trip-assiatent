import { getRuntimeConfig } from "./env";
import { getAdminAuth } from "./firebase-admin";
import { MOCK_SESSION_COOKIE, mockUid, readCookie, verifyMockSessionToken } from "./session";

export type AuthUser = {
  uid: string;
  email: string;
  name: string;
  provider: "firebase" | "mock";
};

/**
 * Resolves the signed-in user for an API route:
 * - mock mode: signed HMAC session cookie created by /api/auth/mock
 * - live mode: Firebase ID token in `Authorization: Bearer <token>`
 */
export async function getAuthUser(request: Request): Promise<AuthUser | null> {
  const config = getRuntimeConfig();

  if (config.mock) {
    const token = readCookie(request.headers.get("cookie"), MOCK_SESSION_COOKIE);
    const session = verifyMockSessionToken(token);
    if (!session) return null;
    return {
      uid: mockUid(session.email),
      email: session.email,
      name: session.name,
      provider: "mock",
    };
  }

  const authorization = request.headers.get("authorization");
  if (!authorization || !authorization.startsWith("Bearer ")) return null;
  const idToken = authorization.slice("Bearer ".length).trim();
  if (!idToken) return null;

  try {
    const decoded = await getAdminAuth().verifyIdToken(idToken);
    return {
      uid: decoded.uid,
      email: decoded.email ?? "",
      name: decoded.name ?? decoded.email ?? "Traveller",
      provider: "firebase",
    };
  } catch (error) {
    console.warn("[auth] Rejected ID token:", (error as Error).message);
    return null;
  }
}
