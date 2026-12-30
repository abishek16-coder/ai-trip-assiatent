import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { getRuntimeConfig } from "./env";
import { hmacBase64Url, safeStringEqual, sha256Hex } from "./ids";

/**
 * Session cookie & password helpers.
 * - Live mode: signed HMAC session cookie (`rw_session`) verified with AUTH_SECRET.
 * - Mock mode: signed HMAC session cookie (`rw_mock_session`) used when DB/AUTH_SECRET are unset.
 */

export const SESSION_COOKIE = "rw_session";
export const MOCK_SESSION_COOKIE = "rw_mock_session";
export const OAUTH_STATE_COOKIE = "rw_oauth_state";
export const MOCK_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

export type LiveSession = {
  uid: string;
  email: string;
  name: string;
  picture: string | null;
  provider: "google" | "password";
  iat: number;
};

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

function liveSecret(): string {
  const secret = getRuntimeConfig().authSecret;
  if (!secret) throw new Error("AUTH_SECRET is not configured.");
  return secret;
}

export function mockUid(email: string): string {
  return `mock_${sha256Hex(email.trim().toLowerCase()).slice(0, 20)}`;
}

export function createLiveSessionToken(session: Omit<LiveSession, "iat">): string {
  const payload: LiveSession = { ...session, iat: Date.now() };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${encoded}.${hmacBase64Url(encoded, liveSecret())}`;
}

export function verifyLiveSessionToken(token: string | null | undefined): LiveSession | null {
  if (!token) return null;
  const secret = getRuntimeConfig().authSecret;
  if (!secret) return null;
  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) return null;
  const expected = hmacBase64Url(encoded, secret);
  if (!safeStringEqual(signature, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Partial<LiveSession>;
    if (
      typeof parsed.uid !== "string" ||
      typeof parsed.email !== "string" ||
      typeof parsed.name !== "string" ||
      typeof parsed.iat !== "number"
    ) {
      return null;
    }
    if (Date.now() - parsed.iat > MOCK_SESSION_MAX_AGE_SECONDS * 1000) return null;
    return {
      uid: parsed.uid,
      email: parsed.email,
      name: parsed.name,
      picture: typeof parsed.picture === "string" ? parsed.picture : null,
      provider: parsed.provider === "google" ? "google" : "password",
      iat: parsed.iat,
    };
  } catch {
    return null;
  }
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

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, "hex");
  const actual = scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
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
