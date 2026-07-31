import "server-only";

/**
 * Minimal Gemini client.
 *
 * Deliberately a hand-rolled `fetch` against the REST endpoint rather than the
 * official SDK: the whole surface we need is one POST with a JSON schema, and
 * this keeps the dependency list (and its version churn) out of the project.
 *
 * Everything here is server-only. `GEMINI_API_KEY` has no `NEXT_PUBLIC_`
 * prefix, so it is never inlined into the browser bundle — an API key that
 * reaches the client is a key anyone can spend.
 */

const API_KEY = (process.env.GEMINI_API_KEY ?? "").trim();
/**
 * `gemini-flash-latest` rather than a pinned version on purpose. Google retires
 * specific versions to *new* API keys while still listing them on /v1beta/models
 * — a freshly created key asking for `gemini-2.5-flash` gets
 * "no longer available to new users" (404) even though it appears in the list.
 * The floating alias sidesteps that class of breakage entirely.
 */
const MODEL = (process.env.GEMINI_MODEL ?? "gemini-flash-latest").trim();
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";

/** AI features hide themselves rather than erroring when no key is present. */
export const isAiConfigured = API_KEY.length > 20 && !API_KEY.startsWith("YOUR_");

/** A JSON Schema subset that Gemini's `responseSchema` accepts. */
export interface ResponseSchema {
  type: "OBJECT" | "ARRAY" | "STRING" | "NUMBER" | "BOOLEAN";
  properties?: Record<string, ResponseSchema & { description?: string }>;
  items?: ResponseSchema;
  required?: string[];
  enum?: string[];
  description?: string;
}

export type AiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; retryable: boolean };

interface GenerateOptions {
  /** Framing instructions. Kept separate from the user turn. */
  system: string;
  /** The actual request. Must never contain names, emails or user ids. */
  prompt: string;
  schema: ResponseSchema;
  /** Low for extraction-style tasks, higher for suggestion variety. */
  temperature?: number;
  /**
   * Must be generous. Current Flash models are *thinking* models: reasoning
   * tokens are billed against this same budget and are invisible in the output.
   * A trivial "macros for chicken breast" extraction spends ~250 tokens
   * thinking before it writes a single character of JSON, so a 300-token cap
   * yields a truncated object and a JSON parse error. Thinking cannot be
   * switched off on these models (`thinkingConfig.thinkingBudget: 0` is
   * rejected outright), so headroom is the only lever.
   */
  maxOutputTokens?: number;
  timeoutMs?: number;
}

/**
 * One structured-JSON call. Returns a discriminated result rather than throwing
 * so callers can degrade gracefully — an AI outage must never take down meal
 * logging, which works perfectly well by hand.
 */
export async function generateJson<T>({
  system,
  prompt,
  schema,
  temperature = 0.2,
  maxOutputTokens = 3000,
  timeoutMs = 25_000,
}: GenerateOptions): Promise<AiResult<T>> {
  if (!isAiConfigured) {
    return { ok: false, error: "AI is not configured.", retryable: false };
  }

  // Don't leave a request hanging: the user is staring at a spinner.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(
      `${ENDPOINT}/${encodeURIComponent(MODEL)}:generateContent`,
      {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          // Header auth rather than ?key= so the secret never lands in a URL,
          // where proxies and logs would capture it.
          "x-goog-api-key": API_KEY,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            temperature,
            maxOutputTokens,
            responseMimeType: "application/json",
            responseSchema: schema,
          },
        }),
      },
    );

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      return { ok: false, ...describeHttpError(response.status, body) };
    }

    const payload = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
      promptFeedback?: { blockReason?: string };
      usageMetadata?: { thoughtsTokenCount?: number };
    };

    if (payload.promptFeedback?.blockReason) {
      return {
        ok: false,
        error: "That request was blocked by the model's safety filter.",
        retryable: false,
      };
    }

    const candidate = payload.candidates?.[0];

    // Thinking tokens are billed against maxOutputTokens and are invisible in
    // the output, so this is the failure mode to name explicitly: without it
    // the caller just sees "malformed JSON" and has no idea why.
    if (candidate?.finishReason === "MAX_TOKENS") {
      const thoughts = payload.usageMetadata?.thoughtsTokenCount ?? 0;
      return {
        ok: false,
        error:
          `The model ran out of output budget${thoughts ? ` after ${thoughts} reasoning tokens` : ""}. ` +
          "Raise maxOutputTokens for this call.",
        retryable: false,
      };
    }

    const text = candidate?.content?.parts?.[0]?.text;
    if (!text) {
      return { ok: false, error: "The model returned an empty response.", retryable: true };
    }

    try {
      return { ok: true, data: JSON.parse(text) as T };
    } catch {
      // responseSchema makes this very unlikely, but a truncated response
      // (hit maxOutputTokens mid-object) still lands here.
      return { ok: false, error: "The model returned malformed JSON.", retryable: true };
    }
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return { ok: false, error: "The AI request timed out.", retryable: true };
    }
    return { ok: false, error: "Could not reach the AI service.", retryable: true };
  } finally {
    clearTimeout(timer);
  }
}

function describeHttpError(status: number, body: string): { error: string; retryable: boolean } {
  switch (status) {
    case 400:
      return {
        error: "The AI request was rejected. Check GEMINI_MODEL is a valid model name.",
        retryable: false,
      };
    case 401:
    case 403:
      return { error: "The Gemini API key was rejected.", retryable: false };
    case 404:
      return {
        error: `Model "${MODEL}" not found. Set GEMINI_MODEL to a model your key can access.`,
        retryable: false,
      };
    case 429:
      // The single most likely failure on a free tier — say so plainly rather
      // than showing a generic error the user can't act on.
      return {
        error: "Free-tier AI limit reached. Try again later, or enter the values by hand.",
        retryable: true,
      };
    default:
      if (status >= 500) return { error: "The AI service is unavailable.", retryable: true };
      return {
        error: `AI request failed (${status}).${body ? ` ${body.slice(0, 120)}` : ""}`,
        retryable: false,
      };
  }
}
