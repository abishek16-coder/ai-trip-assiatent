"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { RuntimeStatus } from "@/lib/env";

export type AuthUser = {
  uid: string;
  email: string;
  name: string;
  picture: string | null;
  provider: "google" | "password" | "mock";
};

export type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  /** True when accounts run on the no-keys demo session instead of Neon Postgres + Google OAuth. */
  mockAuth: boolean;
  status: RuntimeStatus;
  signInWithGoogle: (nextPath?: string) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  signOut: () => Promise<void>;
  authedFetch: (input: string, init?: RequestInit) => Promise<Response>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const MOCK_PROFILE_KEY = "rw_mock_profile_v1";
const MOCK_COOKIE_ENDPOINT = "/api/auth/mock";

export function getAuthErrorMessage(error: unknown): string {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : error && typeof error === "object" && "message" in error
          ? String((error as { message?: unknown }).message ?? "")
          : "";
  if (/failed to fetch|networkerror|load failed/i.test(message)) {
    return "Network error. Check your connection and try again.";
  }
  if (message) return message;
  return "Something went wrong. Please try again.";
}

function nameFromEmail(email: string): string {
  const local = email.split("@")[0] ?? "Traveller";
  const pretty = local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
  return pretty || "Traveller";
}

/* -------------------------------------------------------------------------- */
/*      Demo profile store (localStorage) exposed through useSyncExternalStore */
/* -------------------------------------------------------------------------- */

type MockProfile = { email: string; name: string };

const mockListeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedProfile: MockProfile | null = null;

function parseMockProfile(raw: string | null): MockProfile | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      typeof (parsed as MockProfile).email === "string" &&
      typeof (parsed as MockProfile).name === "string"
    ) {
      return { email: (parsed as MockProfile).email, name: (parsed as MockProfile).name };
    }
  } catch {
    // Corrupt storage — treat as signed out.
  }
  return null;
}

function getMockProfileSnapshot(): MockProfile | null {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(MOCK_PROFILE_KEY);
  } catch {
    raw = null;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedProfile = parseMockProfile(raw);
  }
  return cachedProfile;
}

function subscribeMockProfile(listener: () => void): () => void {
  mockListeners.add(listener);
  return () => mockListeners.delete(listener);
}

function emitMockProfileChange(): void {
  for (const listener of mockListeners) listener();
}

function writeMockProfile(profile: MockProfile | null): void {
  try {
    if (profile) {
      window.localStorage.setItem(MOCK_PROFILE_KEY, JSON.stringify(profile));
    } else {
      window.localStorage.removeItem(MOCK_PROFILE_KEY);
    }
  } catch {
    // Ignore storage quota / private-browsing errors.
  }
  cachedRaw = undefined;
  emitMockProfileChange();
}

async function syncMockCookie(profile: MockProfile | null): Promise<string | null> {
  try {
    const res = await fetch(MOCK_COOKIE_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(profile ? { action: "signin", email: profile.email, name: profile.name } : { action: "signout" }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { uid?: string };
    return data.uid ?? null;
  } catch {
    return null;
  }
}

export function AuthProvider({
  children,
  mockAuth,
  status,
}: {
  children: ReactNode;
  mockAuth: boolean;
  status: RuntimeStatus;
}) {
  const [liveUser, setLiveUser] = useState<AuthUser | null>(null);
  const [liveLoading, setLiveLoading] = useState(!mockAuth);

  const mockProfile = useSyncExternalStore(
    subscribeMockProfile,
    getMockProfileSnapshot,
    () => null,
  );

  useEffect(() => {
    if (mockAuth) {
      if (mockProfile) void syncMockCookie(mockProfile);
      return;
    }

    let cancelled = false;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return null;
        const data = (await res.json()) as { user?: AuthUser | null };
        return data.user ?? null;
      })
      .then((user) => {
        if (!cancelled) setLiveUser(user);
      })
      .catch(() => {
        if (!cancelled) setLiveUser(null);
      })
      .finally(() => {
        if (!cancelled) setLiveLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mockAuth, mockProfile]);

  const user = useMemo<AuthUser | null>(() => {
    if (!mockAuth) return liveUser;
    if (!mockProfile) return null;
    return {
      // Stable client-side key for the mock account; the server scopes data by its cookie session.
      uid: `mock_${mockProfile.email.trim().toLowerCase()}`,
      email: mockProfile.email,
      name: mockProfile.name,
      picture: null,
      provider: "mock",
    };
  }, [mockAuth, liveUser, mockProfile]);

  const loading = mockAuth ? false : liveLoading;

  const signInWithGoogle = useCallback(
    async (nextPath = "/trips") => {
      if (mockAuth) {
        const profile = { email: "demo.traveller@roamwise.local", name: "Demo Traveller" };
        await syncMockCookie(profile);
        writeMockProfile(profile);
        return;
      }
      if (!status.googleOAuthEnabled) {
        throw new Error("Google OAuth is not configured. Check GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.");
      }
      // Navigate to the server OAuth route which redirects to Google.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`${window.location.origin}/api/auth/google?next=${encodeURIComponent(nextPath)}`);
    },
    [mockAuth, status.googleOAuthEnabled],
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      if (mockAuth) {
        const cleanEmail = email.trim().toLowerCase();
        const profile = { email: cleanEmail, name: nameFromEmail(cleanEmail) };
        await syncMockCookie(profile);
        writeMockProfile(profile);
        return;
      }

      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string; user?: AuthUser };
      if (!res.ok || !payload.user) {
        throw new Error(payload.error ?? "Sign-in failed.");
      }
      setLiveUser(payload.user);
    },
    [mockAuth],
  );

  const signUpWithEmail = useCallback(
    async (name: string, email: string, password: string) => {
      if (mockAuth) {
        const cleanEmail = email.trim().toLowerCase();
        const profile = { email: cleanEmail, name: name.trim() || nameFromEmail(cleanEmail) };
        await syncMockCookie(profile);
        writeMockProfile(profile);
        return;
      }

      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string; user?: AuthUser };
      if (!res.ok || !payload.user) {
        throw new Error(payload.error ?? "Sign-up failed.");
      }
      setLiveUser(payload.user);
    },
    [mockAuth],
  );

  const resetPassword = useCallback(
    async () => {
      if (mockAuth) return;
      throw new Error("Password reset emails are not enabled yet. Sign in with Google or create a new account.");
    },
    [mockAuth],
  );

  const updatePassword = useCallback(async () => {
    throw new Error("Password updates are not enabled yet.");
  }, []);

  const signOut = useCallback(async () => {
    if (mockAuth) {
      await syncMockCookie(null);
      writeMockProfile(null);
      return;
    }
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    setLiveUser(null);
  }, [mockAuth]);

  const authedFetch = useCallback((input: string, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    if (typeof init?.body === "string" && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    return fetch(input, { ...init, headers });
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      mockAuth,
      status,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      resetPassword,
      updatePassword,
      signOut,
      authedFetch,
    }),
    [
      user,
      loading,
      mockAuth,
      status,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      resetPassword,
      updatePassword,
      signOut,
      authedFetch,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
