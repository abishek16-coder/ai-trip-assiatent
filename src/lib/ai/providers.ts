import type { AiProviderConfig, AiProviderName } from "../env";

/**
 * AI chat-completions client supporting Gemini (primary), OpenRouter, and Groq.
 * Model IDs and keys always come from env via AiProviderConfig.
 */

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type ChatCompletionRequest = {
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  /** Ask the provider to return a single JSON object. */
  jsonMode?: boolean;
  timeoutMs?: number;
  /** Sent as HTTP-Referer / X-Title to OpenRouter for attribution. */
  appUrl?: string;
  appTitle?: string;
};

export class AiProviderError extends Error {
  readonly provider: AiProviderName;
  readonly status: number | null;
  readonly retryable: boolean;

  constructor(provider: AiProviderName, message: string, options: { status?: number | null; retryable?: boolean } = {}) {
    super(message);
    this.name = "AiProviderError";
    this.provider = provider;
    this.status = options.status ?? null;
    this.retryable = options.retryable ?? true;
  }
}

function providerLabel(provider: AiProviderName): string {
  if (provider === "gemini") return "Gemini";
  if (provider === "openrouter") return "OpenRouter";
  return "Groq";
}

function shouldRetryStatus(status: number): boolean {
  return status === 408 || status === 409 || status === 425 || status === 429 || status >= 500;
}

function extractOpenAiContent(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const choices = (payload as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const message = (choices[0] as { message?: { content?: unknown } } | undefined)?.message;
  const content = message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    const text = content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && typeof (part as { text?: unknown }).text === "string") {
          return (part as { text: string }).text;
        }
        return "";
      })
      .join("");
    return text || null;
  }
  return null;
}

function extractGeminiContent(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const candidates = (payload as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  const parts = (candidates[0] as { content?: { parts?: unknown } } | undefined)?.content?.parts;
  if (!Array.isArray(parts)) return null;
  const text = parts
    .map((part) =>
      part && typeof part === "object" && typeof (part as { text?: unknown }).text === "string"
        ? (part as { text: string }).text
        : "",
    )
    .join("");
  return text || null;
}

function extractErrorMessage(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const error = (body as { error?: unknown }).error;
  if (typeof error === "string") return error.slice(0, 300);
  if (error && typeof error === "object" && typeof (error as { message?: unknown }).message === "string") {
    return (error as { message: string }).message.slice(0, 300);
  }
  return null;
}

async function requestGeminiCompletion(
  config: AiProviderConfig,
  request: ChatCompletionRequest,
  fetchImpl: typeof fetch,
): Promise<string> {
  const systemParts = request.messages
    .filter((m) => m.role === "system")
    .map((m) => ({ text: m.content }));
  const contents = request.messages
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

  const body: Record<string, unknown> = {
    contents,
    generationConfig: {
      temperature: request.temperature ?? 0.75,
      maxOutputTokens: request.maxTokens ?? 16384,
      ...(request.jsonMode === false ? {} : { responseMimeType: "application/json" }),
    },
  };
  if (systemParts.length > 0) {
    body.systemInstruction = { parts: systemParts };
  }

  const url = `${config.baseUrl}/models/${encodeURIComponent(config.model)}:generateContent?key=${encodeURIComponent(config.apiKey)}`;
  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(request.timeoutMs ?? 90_000),
      cache: "no-store",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new AiProviderError("gemini", `Gemini request failed: ${message.slice(0, 240)}`, { retryable: true });
  }

  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const text = await response.text();
      if (text) {
        try {
          detail = extractErrorMessage(JSON.parse(text) as unknown) ?? text.slice(0, 300);
        } catch {
          detail = text.slice(0, 300);
        }
      }
    } catch {
      // Ignore body read failures.
    }
    throw new AiProviderError("gemini", `Gemini responded ${response.status}: ${detail}`, {
      status: response.status,
      retryable: shouldRetryStatus(response.status),
    });
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch (error) {
    throw new AiProviderError("gemini", `Gemini returned invalid JSON envelope: ${(error as Error).message}`, {
      retryable: true,
    });
  }

  const content = extractGeminiContent(payload);
  if (!content) {
    throw new AiProviderError("gemini", "Gemini returned an empty response", { retryable: true });
  }
  return content;
}

export async function requestChatCompletion(
  config: AiProviderConfig,
  request: ChatCompletionRequest,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  if (config.provider === "gemini") {
    return requestGeminiCompletion(config, request, fetchImpl);
  }

  const label = providerLabel(config.provider);
  const headers: Record<string, string> = {
    Authorization: `Bearer ${config.apiKey}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (config.provider === "openrouter") {
    if (request.appUrl) headers["HTTP-Referer"] = request.appUrl;
    headers["X-Title"] = request.appTitle ?? "Payanam — Unga payanam, engal plan";
  }

  const body = {
    model: config.model,
    messages: request.messages,
    temperature: request.temperature ?? 0.75,
    max_tokens: request.maxTokens ?? 16384,
    ...(request.jsonMode === false ? {} : { response_format: { type: "json_object" as const } }),
  };

  let response: Response;
  try {
    response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(request.timeoutMs ?? 90_000),
      cache: "no-store",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new AiProviderError(config.provider, `${label} request failed: ${message.slice(0, 240)}`, { retryable: true });
  }

  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const text = await response.text();
      if (text) {
        try {
          detail = extractErrorMessage(JSON.parse(text) as unknown) ?? text.slice(0, 300);
        } catch {
          detail = text.slice(0, 300);
        }
      }
    } catch {
      // Ignore body read failures.
    }
    throw new AiProviderError(config.provider, `${label} responded ${response.status}: ${detail}`, {
      status: response.status,
      retryable: shouldRetryStatus(response.status),
    });
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch (error) {
    throw new AiProviderError(config.provider, `${label} returned invalid JSON envelope: ${(error as Error).message}`, {
      retryable: true,
    });
  }

  const content = extractOpenAiContent(payload);
  if (!content) {
    throw new AiProviderError(config.provider, `${label} returned an empty response`, { retryable: true });
  }
  return content;
}
