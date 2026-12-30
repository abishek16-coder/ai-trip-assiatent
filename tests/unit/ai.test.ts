import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { z } from "zod";
import type { AiProviderConfig } from "../../src/lib/env";
import { generateMockItinerary } from "../../src/lib/ai/mock";
import { AiProviderError, requestChatCompletion } from "../../src/lib/ai/providers";
import {
  AiGenerationError,
  generateItineraryWithAi,
  generateValidatedWithProviders,
} from "../../src/lib/ai/service";
import { aiTripResponseSchema, type AiTripResponse } from "../../src/lib/schemas";
import { clearAppEnv, jsonResponse, queuedFetch, sampleInput } from "./helpers";

const OPENROUTER: AiProviderConfig = {
  provider: "openrouter",
  apiKey: "or-test-key",
  model: "vendor/primary-model",
  baseUrl: "https://openrouter.ai/api/v1",
};
const GROQ: AiProviderConfig = {
  provider: "groq",
  apiKey: "groq-test-key",
  model: "groq/fallback-model",
  baseUrl: "https://api.groq.com/openai/v1",
};

function chatResponse(content: string): Response {
  return jsonResponse({ choices: [{ message: { role: "assistant", content } }] });
}

function validPayload(): AiTripResponse {
  return generateMockItinerary(sampleInput());
}

const simpleSchema = z.object({ ok: z.literal(true) });

const simpleGeneration = {
  label: "unit test generation",
  prompt: "Return ok:true",
  responseJsonSchema: { type: "object", properties: { ok: { type: "boolean" } } },
  validate: (raw: unknown) => simpleSchema.safeParse(raw),
};

type SimpleResult = { ok: true };

describe("AI provider client + fallback service", () => {
  beforeEach(() => clearAppEnv());

  it("sends an OpenAI-compatible JSON request with config-driven model and OpenRouter headers", async () => {
    const { fetchImpl, calls } = queuedFetch([chatResponse('{"ok":true}')]);
    const content = await requestChatCompletion(
      OPENROUTER,
      {
        messages: [{ role: "user", content: "hi" }],
        appUrl: "https://roamwise.example.com",
        appTitle: "Roamwise Test",
      },
      fetchImpl,
    );
    assert.equal(content, '{"ok":true}');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://openrouter.ai/api/v1/chat/completions");
    const headers = new Headers(calls[0].init?.headers);
    assert.equal(headers.get("authorization"), "Bearer or-test-key");
    assert.equal(headers.get("http-referer"), "https://roamwise.example.com");
    assert.equal(headers.get("x-title"), "Roamwise Test");
    const body = JSON.parse(String(calls[0].init?.body)) as {
      model: string;
      messages: Array<{ role: string; content: string }>;
      response_format?: { type?: string };
      temperature?: number;
      max_tokens?: number;
    };
    assert.equal(body.model, "vendor/primary-model");
    assert.deepEqual(body.response_format, { type: "json_object" });
    assert.equal(body.messages[0].role, "user");
  });

  it("uses Groq's base URL, bearer key and no OpenRouter-only attribution headers", async () => {
    const { fetchImpl, calls } = queuedFetch([chatResponse('{"ok":true}')]);
    await requestChatCompletion(
      GROQ,
      { messages: [{ role: "user", content: "hi" }], appUrl: "https://roamwise.example.com" },
      fetchImpl,
    );
    assert.equal(calls[0].url, "https://api.groq.com/openai/v1/chat/completions");
    const headers = new Headers(calls[0].init?.headers);
    assert.equal(headers.get("authorization"), "Bearer groq-test-key");
    assert.equal(headers.get("http-referer"), null);
    assert.equal(headers.get("x-title"), null);
    assert.equal(JSON.parse(String(calls[0].init?.body)).model, "groq/fallback-model");
  });

  it("accepts content returned as an array of typed text parts", async () => {
    const { fetchImpl } = queuedFetch([
      jsonResponse({
        choices: [{ message: { content: [{ type: "text", text: '{"ok":' }, { type: "text", text: "true}" }] } }],
      }),
    ]);
    const content = await requestChatCompletion(
      OPENROUTER,
      { messages: [{ role: "user", content: "hi" }] },
      fetchImpl,
    );
    assert.equal(content, '{"ok":true}');
  });

  it("classifies HTTP errors and non-retryable statuses", async () => {
    const unauthorized = queuedFetch([jsonResponse({ error: { message: "Invalid API key" } }, 401)]);
    await assert.rejects(
      () => requestChatCompletion(OPENROUTER, { messages: [{ role: "user", content: "hi" }] }, unauthorized.fetchImpl),
      (error: unknown) => {
        assert.ok(error instanceof AiProviderError);
        assert.equal(error.status, 401);
        assert.equal(error.retryable, false);
        assert.match(error.message, /Invalid API key/);
        return true;
      },
    );

    const limited = queuedFetch([jsonResponse({ error: { message: "Slow down" } }, 429)]);
    await assert.rejects(
      () => requestChatCompletion(GROQ, { messages: [{ role: "user", content: "hi" }] }, limited.fetchImpl),
      (error: unknown) => {
        assert.ok(error instanceof AiProviderError);
        assert.equal(error.status, 429);
        assert.equal(error.retryable, true);
        return true;
      },
    );

    const networkDown = queuedFetch([new Error("socket hang up")]);
    await assert.rejects(
      () => requestChatCompletion(GROQ, { messages: [{ role: "user", content: "hi" }] }, networkDown.fetchImpl),
      (error: unknown) => {
        assert.ok(error instanceof AiProviderError);
        assert.equal(error.retryable, true);
        assert.match(error.message, /Groq request failed/);
        return true;
      },
    );
  });

  it("retries a failing primary provider twice, then falls back to Groq and reports its provider", async () => {
    const { fetchImpl, calls } = queuedFetch([
      jsonResponse({ error: "upstream overloaded" }, 503),
      jsonResponse({ error: "still overloaded" }, 502),
      chatResponse('{"ok":true}'),
    ]);
    const result = await generateValidatedWithProviders<SimpleResult>(simpleGeneration, [OPENROUTER, GROQ], {
      fetchImpl,
      appUrl: "https://roamwise.example.com",
    });
    assert.equal(result.provider, "groq");
    assert.equal(result.model, "groq/fallback-model");
    assert.deepEqual(result.data, { ok: true });
    assert.equal(calls.length, 3);
    assert.match(calls[0].url, /openrouter\.ai/);
    assert.match(calls[1].url, /openrouter\.ai/);
    assert.match(calls[2].url, /api\.groq\.com/);
  });

  it("does not retry a non-retryable primary error (401) and moves straight to Groq", async () => {
    const { fetchImpl, calls } = queuedFetch([
      jsonResponse({ error: "bad key" }, 401),
      chatResponse('{"ok":true}'),
    ]);
    const result = await generateValidatedWithProviders<SimpleResult>(simpleGeneration, [OPENROUTER, GROQ], { fetchImpl });
    assert.equal(result.provider, "groq");
    assert.equal(calls.length, 2);
  });

  it("treats malformed JSON and Zod-invalid shapes as retryable invalid responses, then falls back", async () => {
    const { fetchImpl, calls } = queuedFetch([
      chatResponse("not json at all"),
      chatResponse('{"ok":false}'),
      chatResponse('{"ok":true}'),
    ]);
    const result = await generateValidatedWithProviders<SimpleResult>(simpleGeneration, [OPENROUTER, GROQ], { fetchImpl });
    assert.equal(result.provider, "groq");
    assert.deepEqual(result.data, { ok: true });
    assert.equal(calls.length, 3);
  });

  it("throws AiGenerationError after all providers fail and records every attempt", async () => {
    const { fetchImpl, calls } = queuedFetch([
      chatResponse('{"ok":false}'),
      chatResponse("broken"),
      jsonResponse({ error: "bad gateway" }, 502),
      jsonResponse({ error: "bad gateway" }, 502),
    ]);
    await assert.rejects(
      () => generateValidatedWithProviders<SimpleResult>(simpleGeneration, [OPENROUTER, GROQ], { fetchImpl }),
      (error: unknown) => {
        assert.ok(error instanceof AiGenerationError);
        // The last attempt was a retryable provider error (502 from Groq).
        assert.equal(error.kind, "provider_error");
        assert.equal(error.attempts, 4);
        assert.equal(error.providerErrors.length, 2);
        assert.match(error.providerErrors[0], /openrouter/);
        assert.match(error.providerErrors[1], /groq/);
        return true;
      },
    );
    assert.equal(calls.length, 4);
  });

  it("throws immediately with no configured providers", async () => {
    await assert.rejects(
      () => generateValidatedWithProviders<SimpleResult>(simpleGeneration, [], {}),
      (error: unknown) => error instanceof AiGenerationError && error.attempts === 0,
    );
  });

  it("generateItineraryWithAi validates the real itinerary schema and enforces the day count", async () => {
    const payload = validPayload();
    assert.equal(aiTripResponseSchema.safeParse(payload).success, true);

    // 4-day trip: schema-valid JSON with only 3 days must be rejected, then retried/fallen back.
    const shortPayload = { ...payload, days: payload.days.slice(0, 3) };
    const { fetchImpl, calls } = queuedFetch([
      chatResponse(JSON.stringify(shortPayload)),
      chatResponse(JSON.stringify(shortPayload)),
      chatResponse(JSON.stringify(payload)),
    ]);
    const result = await generateItineraryWithAi(sampleInput(), [OPENROUTER, GROQ], { fetchImpl });
    assert.equal(result.provider, "groq");
    assert.equal(result.data.days.length, 4);
    assert.equal(calls.length, 3);

    // The prompt includes the user's destination and JSON schema instructions.
    const body = JSON.parse(String(calls[0].init?.body)) as { messages: Array<{ content: string }> };
    assert.match(body.messages[1].content, /Munnar/);
    assert.match(body.messages[1].content, /RESPONSE JSON SCHEMA/);
  });

  it("rejects an itinerary response whose days are not numbered 1..N", async () => {
    const payload = validPayload();
    const renumbered = { ...payload, days: payload.days.map((d, i) => (i === 0 ? { ...d, day: 3 } : d)) };
    const { fetchImpl, calls } = queuedFetch([
      chatResponse(JSON.stringify(renumbered)),
      chatResponse(JSON.stringify(renumbered)),
    ]);
    await assert.rejects(
      () => generateItineraryWithAi(sampleInput(), [OPENROUTER], { fetchImpl }),
      (error: unknown) => error instanceof AiGenerationError && error.attempts === 2,
    );
    assert.equal(calls.length, 2);
  });

  it("mock AI mode makes no network call and labels the source as mock", async () => {
    const originalFetch = globalThis.fetch;
    let called = false;
    globalThis.fetch = (async () => {
      called = true;
      throw new Error("network should not be used in mock AI mode");
    }) as typeof fetch;
    try {
      const { generateItinerary, regenerateTripDay } = await import("../../src/lib/ai/index");
      const input = sampleInput();
      const result = await generateItinerary(input);
      assert.equal(result.source, "mock");
      assert.equal(result.data.days.length, 4);
      const regenerated = await regenerateTripDay(input, result.data.days, 2, result.data.budget);
      assert.equal(regenerated.source, "mock");
      assert.equal(regenerated.day.day, 2);
      assert.equal(called, false);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
