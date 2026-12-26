import { getRuntimeConfig } from "./env";
import { hmacBase64Url, safeStringEqual, sha256Hex } from "./ids";

/**
 * Demo-mode session cookie helpers. Used ONLY when Firebase is not configured
 * (mock mode). Live mode verifies Firebase ID tokens instead.
 */

export const MOCK_SESSION_COOKIE = "rw_mock_session";
export const MOCK_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

export type MockSession = {
  email: string;
  name: string;
  /** Issued-at, milliseconds since epoch. */
  iat: number;
};

function mockSecret(): string {
  const configured = process.env.MOCK_SESSION_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : "roamwise-mock-mode-local-session-secret";
}

export function mockUid(email: string): string {
  return `mock_${sha256Hex(email.trim().toLowerCase()).slice(0, 20)}`;
}

export function createMockSessionToken(email: string, name: string): string {
  const payload: MockSession = { email, name, iat: Date.now() };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${encoded}.${hmacBase64Url(encoded, mockSecret())}`;
}

export function verifyMockSessionToken(token: string | null | undefined): MockSession | null {
  if (!token) return null;
  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) return null;
  const expected = hmacBase64Url(encoded, mockSecret());
  if (!safeStringEqual(signature, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Partial<MockSession>;
    if (typeof parsed.email !== "string" || typeof parsed.name !== "string" || typeof parsed.iat !== "number") {
      return null;
    }
    // Expire sessions after 30 days.
    if (Date.now() - parsed.iat > MOCK_SESSION_MAX_AGE_SECONDS * 1000) return null;
    return { email: parsed.email, name: parsed.name, iat: parsed.iat };
  } catch {
    return null;
  }
}

export function readCookie(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    if (key !== name) continue;
    const value = part.slice(index + 1).trim();
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }
  return null;
}

export function nameFromEmailAddress(email: string): string {
  const local = email.split("@")[0] ?? "Traveller";
  const pretty = local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
  return pretty || "Traveller";
}

export function mockCookieOptions(maxAgeSeconds: number) {
  const { appUrl } = getRuntimeConfig();
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: appUrl.startsWith("https://"),
    path: "/",
    maxAge: maxAgeSeconds,
  };
}
