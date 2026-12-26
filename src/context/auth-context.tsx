"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { getApp, getApps, initializeApp } from "firebase/app";
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type Auth,
  type User,
} from "firebase/auth";
import type { ClientFirebaseConfig, RuntimeStatus } from "@/lib/env";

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
  /** True when accounts run on the no-keys demo session instead of Firebase Auth. */
  mockAuth: boolean;
  status: RuntimeStatus;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Fetch wrapper that attaches the Firebase ID token in live mode and retries once on 401. */
  authedFetch: (input: string, init?: RequestInit) => Promise<Response>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const MOCK_PROFILE_KEY = "rw_mock_profile_v1";
const MOCK_COOKIE_ENDPOINT = "/api/auth/mock";

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  "auth/invalid-credential": "Incorrect email or password. Try again or reset your password.",
  "auth/invalid-login-credentials": "Incorrect email or password. Try again or reset your password.",
  "auth/user-not-found": "No account was found with this email.",
  "auth/wrong-password": "Incorrect email or password.",
  "auth/email-already-in-use": "An account with this email already exists. Try signing in instead.",
  "auth/weak-password": "Password should be at least 6 characters.",
  "auth/invalid-email": "Enter a valid email address.",
  "auth/user-disabled": "This account has been disabled.",
  "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
  "auth/popup-closed-by-user": "Google sign-in was closed before it finished.",
  "auth/cancelled-popup-request": "Google sign-in was cancelled.",
  "auth/popup-blocked": "Your browser blocked the sign-in popup. Allow popups for this site and try again.",
  "auth/operation-not-allowed": "This sign-in method is not enabled in your Firebase project yet.",
  "auth/unauthorized-domain": "This domain is not authorised in Firebase Authentication settings.",
  "auth/network-request-failed": "Network error. Check your connection and try again.",
};

export function getAuthErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "code" in error) {
    const code = String((error as { code?: unknown }).code ?? "");
    if (AUTH_ERROR_MESSAGES[code]) return AUTH_ERROR_MESSAGES[code];
  }
  if (error instanceof Error && error.message) return error.message;
  return "Something went wrong. Please try again.";
}

function mapFirebaseUser(firebaseUser: User): AuthUser {
  const providerId = firebaseUser.providerData[0]?.providerId;
  return {
    uid: firebaseUser.uid,
    email: firebaseUser.email ?? "",
    name: firebaseUser.displayName ?? (firebaseUser.email ? firebaseUser.email.split("@")[0] : "Traveller"),
    picture: firebaseUser.photoURL,
    provider: providerId === "google.com" ? "google" : "password",
  };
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

/** `undefined` during server render + hydration means "still resolving". */
function getMockProfileServerSnapshot(): undefined {
  return undefined;
}

function subscribeMockProfile(onStoreChange: () => void): () => void {
  mockListeners.add(onStoreChange);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === MOCK_PROFILE_KEY) onStoreChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    mockListeners.delete(onStoreChange);
    window.removeEventListener("storage", onStorage);
  };
}

function writeMockProfile(profile: MockProfile | null): void {
  const raw = profile ? JSON.stringify(profile) : null;
  try {
    if (raw) window.localStorage.setItem(MOCK_PROFILE_KEY, raw);
    else window.localStorage.removeItem(MOCK_PROFILE_KEY);
  } catch {
    // Storage can be unavailable (private mode); the cookie session still works.
  }
  cachedRaw = raw;
  cachedProfile = profile;
  mockListeners.forEach((listener) => listener());
}

/* -------------------------------------------------------------------------- */
/*                                 Provider                                   */
/* -------------------------------------------------------------------------- */

export function AuthProvider({
  children,
  mockAuth,
  firebaseConfig,
  status,
}: {
  children: ReactNode;
  mockAuth: boolean;
  firebaseConfig: ClientFirebaseConfig | null;
  status: RuntimeStatus;
}) {
  const mockProfile = useSyncExternalStore(
    subscribeMockProfile,
    getMockProfileSnapshot,
    getMockProfileServerSnapshot,
  );
  const [liveUser, setLiveUser] = useState<AuthUser | null>(null);
  const [liveLoading, setLiveLoading] = useState(true);
  const authRef = useRef<Auth | null>(null);
  // Capture the config once; the root layout passes the same values on every render.
  const configRef = useRef(firebaseConfig);

  useEffect(() => {
    if (mockAuth) return;
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    const config = configRef.current;
    if (!config) {
      console.error("[auth] Firebase is enabled but the client config is missing.");
      queueMicrotask(() => {
        if (!cancelled) setLiveLoading(false);
      });
      return;
    }

    try {
      const app = getApps().length > 0 ? getApp() : initializeApp(config);
      const auth = getAuth(app);
      authRef.current = auth;

      void setPersistence(auth, browserLocalPersistence).catch(() => {
        // Some browsers/privacy modes block persistence; session-only auth still works.
      });

      unsubscribe = onAuthStateChanged(
        auth,
        (firebaseUser) => {
          if (cancelled) return;
          setLiveUser(firebaseUser ? mapFirebaseUser(firebaseUser) : null);
          setLiveLoading(false);
        },
        (error) => {
          console.error("[auth] onAuthStateChanged failed", error);
          if (!cancelled) setLiveLoading(false);
        },
      );
    } catch (error) {
      console.error("[auth] Firebase initialisation failed", error);
      queueMicrotask(() => {
        if (!cancelled) setLiveLoading(false);
      });
    }

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [mockAuth]);

  const user = useMemo<AuthUser | null>(() => {
    if (mockAuth) {
      if (!mockProfile) return null;
      return { uid: "mock-local", email: mockProfile.email, name: mockProfile.name, picture: null, provider: "mock" };
    }
    return liveUser;
  }, [mockAuth, mockProfile, liveUser]);

  const loading = mockAuth ? mockProfile === undefined : liveLoading;

  const mockSignIn = useCallback(async (email: string, name: string) => {
    const response = await fetch(MOCK_COOKIE_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ action: "signin", email, name }),
    });
    const payload = (await response.json().catch(() => ({}))) as { error?: string; user?: MockProfile };
    if (!response.ok) {
      throw new Error(payload.error ?? "Demo sign-in failed. Please try again.");
    }
    writeMockProfile(payload.user ?? { email, name });
  }, []);

  const getToken = useCallback(
    async (forceRefresh = false): Promise<string | null> => {
      if (mockAuth) return null;
      const current = authRef.current?.currentUser;
      if (!current) return null;
      try {
        return await current.getIdToken(forceRefresh);
      } catch (error) {
        console.error("[auth] Could not read ID token", error);
        return null;
      }
    },
    [mockAuth],
  );

  const signInWithGoogle = useCallback(async () => {
    if (mockAuth) {
      // Clearly-labelled simulated Google account for demo mode.
      await mockSignIn("demo.traveller@example.com", "Demo Traveller");
      return;
    }
    const auth = authRef.current;
    if (!auth) throw new Error("Sign-in is still starting up. Please try again in a second.");
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    await signInWithPopup(auth, provider);
  }, [mockAuth, mockSignIn]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      if (mockAuth) {
        await mockSignIn(email.trim().toLowerCase(), nameFromEmail(email.trim().toLowerCase()));
        return;
      }
      const auth = authRef.current;
      if (!auth) throw new Error("Sign-in is still starting up. Please try again in a second.");
      await signInWithEmailAndPassword(auth, email.trim(), password);
    },
    [mockAuth, mockSignIn],
  );

  const signUpWithEmail = useCallback(
    async (name: string, email: string, password: string) => {
      if (mockAuth) {
        await mockSignIn(email.trim().toLowerCase(), name.trim() || nameFromEmail(email.trim().toLowerCase()));
        return;
      }
      const auth = authRef.current;
      if (!auth) throw new Error("Sign-in is still starting up. Please try again in a second.");
      const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (name.trim()) {
        await updateProfile(credential.user, { displayName: name.trim() });
        setLiveUser(mapFirebaseUser(credential.user));
      }
    },
    [mockAuth, mockSignIn],
  );

  const resetPassword = useCallback(
    async (email: string) => {
      if (mockAuth) {
        // No real mailbox in demo mode; pretend the reset email was "sent".
        await new Promise((resolve) => setTimeout(resolve, 300));
        return;
      }
      const auth = authRef.current;
      if (!auth) throw new Error("Sign-in is still starting up. Please try again in a second.");
      await sendPasswordResetEmail(auth, email.trim());
    },
    [mockAuth],
  );

  const signOut = useCallback(async () => {
    writeMockProfile(null);
    // Clear the demo cookie in both modes (harmless in live mode).
    await fetch(MOCK_COOKIE_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ action: "signout" }),
    }).catch(() => undefined);

    if (!mockAuth && authRef.current) {
      await firebaseSignOut(authRef.current);
    }
  }, [mockAuth]);

  const authedFetch = useCallback(
    async (input: string, init: RequestInit = {}): Promise<Response> => {
      const run = async (forceRefresh: boolean): Promise<Response> => {
        const headers = new Headers(init.headers);
        if (!mockAuth) {
          const token = await getToken(forceRefresh);
          if (token) headers.set("Authorization", `Bearer ${token}`);
        }
        if (typeof init.body === "string" && !headers.has("Content-Type")) {
          headers.set("Content-Type", "application/json");
        }
        return fetch(input, { ...init, headers, credentials: "same-origin" });
      };

      const response = await run(false);
      if (response.status === 401 && !mockAuth) {
        // Token may have expired or been revoked — refresh once and retry.
        return run(true);
      }
      return response;
    },
    [getToken, mockAuth],
  );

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
      signOut,
      authedFetch,
    }),
    [user, loading, mockAuth, status, signInWithGoogle, signInWithEmail, signUpWithEmail, resetPassword, signOut, authedFetch],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside <AuthProvider>.");
  }
  return context;
}
