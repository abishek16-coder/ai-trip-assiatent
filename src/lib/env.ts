/**
 * Server-side runtime configuration and mock-mode detection.
 *
 * The app must run with zero API keys. Every external integration
 * (Gemini/OpenRouter/Groq, Google Places, Mapbox, Open-Meteo, Neon Postgres,
 * Google OAuth, Gmail) falls back to a clearly-labelled mock when its
 * configuration is missing. `MOCK_MODE=true` forces every integration into
 * mock mode.
 */

export type AiProviderName = "gemini" | "openrouter" | "groq";

export type AiProviderConfig = {
  provider: AiProviderName;
  apiKey: string;
  model: string;
  /** API base URL without a trailing slash. */
  baseUrl: string;
};

export type RuntimeConfig = {
  /** True when accounts + saved trips run on the in-memory mock instead of Neon Postgres. */
  mock: boolean;
  forcedMock: boolean;
  databaseUrl: string | null;
  authSecret: string | null;
  missingDb: string[];

  googleOAuth: { clientId: string; clientSecret: string } | null;
  googleOAuthEnabled: boolean;

  /** Configured AI providers in priority order (Gemini, OpenRouter, Groq). */
  aiProviders: AiProviderConfig[];
  aiMode: "live" | "mock";
  aiModel: string | null;
  aiMissing: string[];

  geocodeMode: "google" | "mock";
  googlePlacesApiKey: string | null;
  mapboxToken: string | null;

  /** Open-Meteo needs no API key; MOCK_MODE=true forces sample weather. */
  weatherMode: "open-meteo" | "mock";

  emailMode: "gmail" | "mock";
  gmailUser: string | null;
  gmailAppPassword: string | null;
  ownerEmail: string | null;
  emailMissing: string[];

  appUrl: string;
};

/** Safe subset sent to client components / rendered in the demo banner. */
export type RuntimeStatus = {
  mockAuth: boolean;
  googleOAuthEnabled: boolean;
  mockAI: boolean;
  mockEmail: boolean;
  mockGeocode: boolean;
  mockWeather: boolean;
  forcedMock: boolean;
  aiModel: string | null;
  aiMissing: string[];
  emailMissing: string[];
  dbMissing: string[];
};

const GEMINI_DEFAULT_MODEL = "gemini-3.5-flash-lite";
const GEMINI_DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const OPENROUTER_DEFAULT_BASE_URL = "https://openrouter.ai/api/v1";
const GROQ_DEFAULT_BASE_URL = "https://api.groq.com/openai/v1";

function readEnv(name: string): string | null {
  const value = process.env[name];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function stripTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

function readAiProviders(): { providers: AiProviderConfig[]; missing: string[] } {
  const missing: string[] = [];
  const providers: AiProviderConfig[] = [];

  const geminiKey = readEnv("GEMINI_API_KEY");
  const geminiModel = readEnv("GEMINI_MODEL") ?? GEMINI_DEFAULT_MODEL;
  if (geminiKey) {
    providers.push({
      provider: "gemini",
      apiKey: geminiKey,
      model: geminiModel,
      baseUrl: stripTrailingSlash(readEnv("GEMINI_BASE_URL") ?? GEMINI_DEFAULT_BASE_URL),
    });
  } else {
    missing.push("GEMINI_API_KEY");
  }

  const openrouterKey = readEnv("OPENROUTER_API_KEY");
  const openrouterModel = readEnv("OPENROUTER_MODEL");
  if (openrouterKey && openrouterModel) {
    providers.push({
      provider: "openrouter",
      apiKey: openrouterKey,
      model: openrouterModel,
      baseUrl: stripTrailingSlash(readEnv("OPENROUTER_BASE_URL") ?? OPENROUTER_DEFAULT_BASE_URL),
    });
  }

  const groqKey = readEnv("GROQ_API_KEY");
  const groqModel = readEnv("GROQ_MODEL");
  if (groqKey && groqModel) {
    providers.push({
      provider: "groq",
      apiKey: groqKey,
      model: groqModel,
      baseUrl: stripTrailingSlash(readEnv("GROQ_BASE_URL") ?? GROQ_DEFAULT_BASE_URL),
    });
  }

  return { providers, missing };
}

function providerDisplayName(provider: AiProviderName): string {
  if (provider === "gemini") return "Gemini";
  if (provider === "openrouter") return "OpenRouter";
  return "Groq";
}

function describeAiModel(providers: AiProviderConfig[]): string | null {
  const [primary, fallback] = providers;
  if (!primary) return null;
  const label = `${primary.model} via ${providerDisplayName(primary.provider)}`;
  return fallback ? `${label} (fallback: ${providerDisplayName(fallback.provider)})` : label;
}

export function getRuntimeConfig(): RuntimeConfig {
  const forcedMock = (readEnv("MOCK_MODE") ?? "").toLowerCase() === "true";

  const databaseUrl = readEnv("DATABASE_URL");
  const authSecret = readEnv("AUTH_SECRET");
  const missingDb: string[] = [];
  if (!databaseUrl) missingDb.push("DATABASE_URL");
  if (!authSecret || authSecret === "generate_a_long_random_secret") missingDb.push("AUTH_SECRET");

  const mock = forcedMock || missingDb.length > 0 || !databaseUrl || !authSecret;

  const googleClientId = readEnv("GOOGLE_CLIENT_ID");
  const googleClientSecret = readEnv("GOOGLE_CLIENT_SECRET");
  const googleOAuth =
    !mock && googleClientId && googleClientSecret
      ? { clientId: googleClientId, clientSecret: googleClientSecret }
      : null;

  const { providers: aiProviders, missing: aiMissing } = readAiProviders();
  const aiMode: "live" | "mock" = forcedMock || aiProviders.length === 0 ? "mock" : "live";

  const googlePlacesApiKey = readEnv("GOOGLE_PLACES_API_KEY");
  const geocodeMode: "google" | "mock" = forcedMock || !googlePlacesApiKey ? "mock" : "google";
  const mapboxToken = forcedMock ? null : readEnv("NEXT_PUBLIC_MAPBOX_TOKEN");

  const weatherMode: "open-meteo" | "mock" = forcedMock ? "mock" : "open-meteo";

  const gmailUser = readEnv("GMAIL_USER");
  const gmailAppPassword = readEnv("GMAIL_APP_PASSWORD");
  const ownerEmail = readEnv("OWNER_EMAIL") ?? gmailUser;
  const emailMissing: string[] = [];
  if (!gmailUser) emailMissing.push("GMAIL_USER");
  if (!gmailAppPassword) emailMissing.push("GMAIL_APP_PASSWORD");
  const emailMode: "gmail" | "mock" = forcedMock || emailMissing.length > 0 ? "mock" : "gmail";

  const appUrl = (readEnv("NEXT_PUBLIC_APP_URL") ?? "http://localhost:3000").replace(/\/+$/, "");

  return {
    mock,
    forcedMock,
    databaseUrl: mock ? null : databaseUrl,
    authSecret: mock ? null : authSecret,
    missingDb,
    googleOAuth,
    googleOAuthEnabled: Boolean(googleOAuth),
    aiProviders: aiMode === "mock" ? [] : aiProviders,
    aiMode,
    aiModel: aiMode === "mock" ? null : describeAiModel(aiProviders),
    aiMissing,
    geocodeMode,
    googlePlacesApiKey: geocodeMode === "google" ? googlePlacesApiKey : null,
    mapboxToken,
    weatherMode,
    emailMode,
    gmailUser: emailMode === "gmail" ? gmailUser : null,
    gmailAppPassword: emailMode === "gmail" ? gmailAppPassword : null,
    ownerEmail,
    emailMissing,
    appUrl,
  };
}

export function getRuntimeStatus(config: RuntimeConfig = getRuntimeConfig()): RuntimeStatus {
  return {
    mockAuth: config.mock,
    googleOAuthEnabled: config.googleOAuthEnabled,
    mockAI: config.aiMode === "mock",
    mockEmail: config.emailMode === "mock",
    mockGeocode: config.geocodeMode === "mock",
    mockWeather: config.weatherMode === "mock",
    forcedMock: config.forcedMock,
    aiModel: config.aiModel,
    aiMissing: config.aiMissing,
    emailMissing: config.emailMissing,
    dbMissing: config.missingDb,
  };
}
