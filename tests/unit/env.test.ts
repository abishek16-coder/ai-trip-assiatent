import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { getRuntimeConfig, getRuntimeStatus } from "../../src/lib/env";
import { clearAppEnv, setEnv } from "./helpers";

const FULL_DB = {
  DATABASE_URL: "postgresql://user:pass@ep-test.neon.tech/neondb?sslmode=require",
  AUTH_SECRET: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  GOOGLE_CLIENT_ID: "google-client-id",
  GOOGLE_CLIENT_SECRET: "google-client-secret",
} as const;

describe("runtime config (env modes)", () => {
  beforeEach(() => clearAppEnv());

  it("runs every integration in mock mode with zero keys", () => {
    const config = getRuntimeConfig();
    assert.equal(config.mock, true);
    assert.equal(config.forcedMock, false);
    assert.equal(config.aiMode, "mock");
    assert.equal(config.aiProviders.length, 0);
    assert.equal(config.geocodeMode, "mock");
    assert.equal(config.googlePlacesApiKey, null);
    assert.equal(config.emailMode, "mock");
    assert.equal(config.weatherMode, "open-meteo");
    assert.equal(config.databaseUrl, null);
    assert.ok(config.missingDb.includes("DATABASE_URL"));
    assert.ok(config.missingDb.includes("AUTH_SECRET"));
    assert.ok(config.aiMissing.includes("GEMINI_API_KEY"));
  });

  it("recognises a complete Neon + Auth configuration as live accounts + storage", () => {
    setEnv(FULL_DB);
    const config = getRuntimeConfig();
    assert.equal(config.mock, false);
    assert.equal(config.databaseUrl, FULL_DB.DATABASE_URL);
    assert.equal(config.authSecret, FULL_DB.AUTH_SECRET);
    assert.equal(config.googleOAuthEnabled, true);
    assert.equal(config.aiMode, "mock");
    assert.equal(config.geocodeMode, "mock");
    assert.equal(config.emailMode, "mock");
  });

  it("keeps accounts in mock mode when AUTH_SECRET is missing or placeholder", () => {
    setEnv({
      DATABASE_URL: FULL_DB.DATABASE_URL,
      AUTH_SECRET: "generate_a_long_random_secret",
    });
    const config = getRuntimeConfig();
    assert.equal(config.mock, true);
    assert.deepEqual(config.missingDb, ["AUTH_SECRET"]);
  });

  it("orders AI providers Gemini first then OpenRouter and Groq", () => {
    setEnv({
      GEMINI_API_KEY: "gem-key",
      OPENROUTER_API_KEY: "or-key",
      OPENROUTER_MODEL: "vendor/model-a",
      GROQ_API_KEY: "groq-key",
      GROQ_MODEL: "llama-test-model",
    });
    const config = getRuntimeConfig();
    assert.equal(config.aiMode, "live");
    assert.equal(config.aiProviders.length, 3);
    assert.deepEqual(
      config.aiProviders.map((p) => p.provider),
      ["gemini", "openrouter", "groq"],
    );
    assert.equal(config.aiProviders[0]?.model, "gemini-3.5-flash-lite");
    assert.match(config.aiModel ?? "", /gemini-3.5-flash-lite via Gemini/);
  });

  it("supports Gemini-only, Groq-only and OpenRouter-only configurations", () => {
    setEnv({ GEMINI_API_KEY: "gem-key", GEMINI_MODEL: "gemini-2.5-pro" });
    let config = getRuntimeConfig();
    assert.equal(config.aiMode, "live");
    assert.deepEqual(config.aiProviders.map((p) => p.provider), ["gemini"]);
    assert.equal(config.aiProviders[0]?.model, "gemini-2.5-pro");

    clearAppEnv();
    setEnv({ GROQ_API_KEY: "groq-key", GROQ_MODEL: "groq-model" });
    config = getRuntimeConfig();
    assert.equal(config.aiMode, "live");
    assert.deepEqual(config.aiProviders.map((p) => p.provider), ["groq"]);
  });

  it("switches Google Places, Mapbox, Gmail and custom AI base URLs on when configured", () => {
    setEnv({
      GOOGLE_PLACES_API_KEY: "AIza-test",
      NEXT_PUBLIC_MAPBOX_TOKEN: "pk.test",
      GMAIL_USER: "owner@gmail.com",
      GMAIL_APP_PASSWORD: "abcdefghijklmnop",
      GEMINI_API_KEY: "gem-key",
      GEMINI_BASE_URL: "https://proxy.example.com/v1beta/",
      NEXT_PUBLIC_APP_URL: "https://app.example.com/",
    });
    const config = getRuntimeConfig();
    assert.equal(config.geocodeMode, "google");
    assert.equal(config.googlePlacesApiKey, "AIza-test");
    assert.equal(config.mapboxToken, "pk.test");
    assert.equal(config.emailMode, "gmail");
    assert.equal(config.gmailUser, "owner@gmail.com");
    assert.equal(config.ownerEmail, "owner@gmail.com");
    assert.equal(config.aiProviders[0]?.baseUrl, "https://proxy.example.com/v1beta");
    assert.equal(config.appUrl, "https://app.example.com");
  });

  it("treats a partial Gmail setup as mock email and lists the missing keys", () => {
    setEnv({ GMAIL_USER: "owner@gmail.com" });
    const config = getRuntimeConfig();
    assert.equal(config.emailMode, "mock");
    assert.equal(config.gmailUser, null);
    assert.deepEqual(config.emailMissing, ["GMAIL_APP_PASSWORD"]);
  });

  it("MOCK_MODE=true forces every integration into mock mode even when all keys exist", () => {
    setEnv({
      ...FULL_DB,
      MOCK_MODE: "true",
      GEMINI_API_KEY: "gem-key",
      GOOGLE_PLACES_API_KEY: "AIza-test",
      NEXT_PUBLIC_MAPBOX_TOKEN: "pk.test",
      GMAIL_USER: "owner@gmail.com",
      GMAIL_APP_PASSWORD: "abcdefghijklmnop",
    });
    const config = getRuntimeConfig();
    assert.equal(config.forcedMock, true);
    assert.equal(config.mock, true);
    assert.equal(config.aiMode, "mock");
    assert.equal(config.aiProviders.length, 0);
    assert.equal(config.geocodeMode, "mock");
    assert.equal(config.googlePlacesApiKey, null);
    assert.equal(config.weatherMode, "mock");
    assert.equal(config.emailMode, "mock");
    assert.equal(config.gmailUser, null);

    const status = getRuntimeStatus(config);
    assert.equal(status.mockAuth, true);
    assert.equal(status.mockAI, true);
    assert.equal(status.mockGeocode, true);
    assert.equal(status.mockWeather, true);
    assert.equal(status.mockEmail, true);
    assert.equal(status.forcedMock, true);
  });

  it("reports a fully live status with no forced mocks", () => {
    setEnv({
      ...FULL_DB,
      GEMINI_API_KEY: "gem-key",
      GOOGLE_PLACES_API_KEY: "AIza-test",
      NEXT_PUBLIC_MAPBOX_TOKEN: "pk.test",
      GMAIL_USER: "owner@gmail.com",
      GMAIL_APP_PASSWORD: "abcdefghijklmnop",
    });
    const status = getRuntimeStatus(getRuntimeConfig());
    assert.equal(status.mockAuth, false);
    assert.equal(status.googleOAuthEnabled, true);
    assert.equal(status.mockAI, false);
    assert.equal(status.mockGeocode, false);
    assert.equal(status.mockWeather, false);
    assert.equal(status.mockEmail, false);
    assert.deepEqual(status.dbMissing, []);
    assert.deepEqual(status.emailMissing, []);
  });
});
