/**
 * Server-side runtime configuration and mock-mode detection.
 *
 * The app must run with zero API keys. Every external integration (Firebase,
 * Gemini, Gmail) falls back to a clearly-labelled mock when its configuration
 * is missing. `MOCK_MODE=true` forces every integration into mock mode.
 */

export type ClientFirebaseConfig = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
};

export type ServiceAccount = {
  projectId: string;
  clientEmail: string;
  privateKey: string;
};

export type RuntimeConfig = {
  /** True when accounts + saved trips run on the in-memory mock instead of Firebase. */
  mock: boolean;
  forcedMock: boolean;
  missingFirebase: string[];
  firebaseClient: ClientFirebaseConfig | null;
  serviceAccount: ServiceAccount | null;
  aiMode: "gemini" | "mock";
  aiModel: string | null;
  geminiApiKey: string | null;
  emailMode: "gmail" | "mock";
  gmailUser: string | null;
  gmailAppPassword: string | null;
  ownerEmail: string | null;
  appUrl: string;
  nominatimUserAgent: string;
};

/** Safe subset sent to client components / rendered in the demo banner. */
export type RuntimeStatus = {
  mockAuth: boolean;
  mockAI: boolean;
  mockEmail: boolean;
  forcedMock: boolean;
  aiModel: string | null;
  aiMissing: string[];
  emailMissing: string[];
  firebaseMissing: string[];
};

function readEnv(name: string): string | null {
  const value = process.env[name];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readFirebaseClientConfig(): { config: ClientFirebaseConfig | null; missing: string[] } {
  const apiKey = readEnv("NEXT_PUBLIC_FIREBASE_API_KEY");
  const authDomain = readEnv("NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN");
  const projectId = readEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID");
  const appId = readEnv("NEXT_PUBLIC_FIREBASE_APP_ID");
  const missing: string[] = [];
  if (!apiKey) missing.push("NEXT_PUBLIC_FIREBASE_API_KEY");
  if (!authDomain) missing.push("NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN");
  if (!projectId) missing.push("NEXT_PUBLIC_FIREBASE_PROJECT_ID");
  if (!appId) missing.push("NEXT_PUBLIC_FIREBASE_APP_ID");
  if (missing.length > 0) return { config: null, missing };
  return { config: { apiKey: apiKey!, authDomain: authDomain!, projectId: projectId!, appId: appId! }, missing };
}

function normalizePrivateKey(key: string): string {
  return key.replace(/\\n/g, "\n");
}

function readServiceAccount(): ServiceAccount | null {
  const json = readEnv("FIREBASE_SERVICE_ACCOUNT_JSON");
  if (json) {
    try {
      const parsed = JSON.parse(json) as Record<string, unknown>;
      const projectId = parsed.project_id;
      const clientEmail = parsed.client_email;
      const privateKey = parsed.private_key;
      if (typeof projectId === "string" && typeof clientEmail === "string" && typeof privateKey === "string") {
        return { projectId, clientEmail, privateKey: normalizePrivateKey(privateKey) };
      }
    } catch (error) {
      console.warn("[env] FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON:", (error as Error).message);
    }
  }
  const projectId = readEnv("FIREBASE_PROJECT_ID");
  const clientEmail = readEnv("FIREBASE_CLIENT_EMAIL");
  const privateKey = readEnv("FIREBASE_PRIVATE_KEY");
  if (projectId && clientEmail && privateKey) {
    return { projectId, clientEmail, privateKey: normalizePrivateKey(privateKey) };
  }
  return null;
}

export function getRuntimeConfig(): RuntimeConfig {
  const forcedMock = (readEnv("MOCK_MODE") ?? "").toLowerCase() === "true";
  const { config: firebaseClient, missing: clientMissing } = readFirebaseClientConfig();
  const serviceAccount = readServiceAccount();

  const missingFirebase = [...clientMissing];
  if (!serviceAccount) {
    missingFirebase.push(
      "FIREBASE_SERVICE_ACCOUNT_JSON (or FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY)",
    );
  }

  // Accounts + trips only run on Firebase when BOTH the browser SDK config and
  // the server Admin credentials exist. Anything less would half-work.
  const mock = forcedMock || missingFirebase.length > 0 || !firebaseClient || !serviceAccount;

  const geminiApiKey = readEnv("GEMINI_API_KEY");
  const aiModel = readEnv("GEMINI_MODEL");
  const aiMode: "gemini" | "mock" = forcedMock || !geminiApiKey || !aiModel ? "mock" : "gemini";

  const gmailUser = readEnv("GMAIL_USER");
  const gmailAppPassword = readEnv("GMAIL_APP_PASSWORD");
  const ownerEmail = readEnv("OWNER_EMAIL");
  const emailMode: "gmail" | "mock" = forcedMock || !gmailUser || !gmailAppPassword || !ownerEmail ? "mock" : "gmail";

  const appUrl = (readEnv("NEXT_PUBLIC_APP_URL") ?? "http://localhost:3000").replace(/\/+$/, "");
  // Nominatim asks for a User-Agent that identifies the application. Avoid
  // placeholder emails like example.com in the default (they get blocked) —
  // set NOMINATIM_USER_AGENT with your real contact in production.
  const nominatimUserAgent =
    readEnv("NOMINATIM_USER_AGENT") ?? "Roamwise-AI-Trip-Planner/1.0 (self-hosted; set NOMINATIM_USER_AGENT)";

  return {
    mock,
    forcedMock,
    missingFirebase,
    firebaseClient: mock ? null : firebaseClient,
    serviceAccount: mock ? null : serviceAccount,
    aiMode,
    aiModel,
    geminiApiKey,
    emailMode,
    gmailUser,
    gmailAppPassword,
    ownerEmail,
    appUrl,
    nominatimUserAgent,
  };
}

/** True when accounts, saved trips, sharing, bookings and rate limits use Firebase. */
export function isFirebaseLive(): boolean {
  return !getRuntimeConfig().mock;
}

export function getRuntimeStatus(config: RuntimeConfig = getRuntimeConfig()): RuntimeStatus {
  const aiMissing: string[] = [];
  if (!config.geminiApiKey) aiMissing.push("GEMINI_API_KEY");
  if (!config.aiModel) aiMissing.push("GEMINI_MODEL");

  const emailMissing: string[] = [];
  if (!config.gmailUser) emailMissing.push("GMAIL_USER");
  if (!config.gmailAppPassword) emailMissing.push("GMAIL_APP_PASSWORD");
  if (!config.ownerEmail) emailMissing.push("OWNER_EMAIL");

  return {
    mockAuth: config.mock,
    mockAI: config.aiMode === "mock",
    mockEmail: config.emailMode === "mock",
    forcedMock: config.forcedMock,
    aiModel: config.aiModel,
    aiMissing,
    emailMissing,
    firebaseMissing: config.missingFirebase,
  };
}
