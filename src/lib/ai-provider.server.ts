import {
  streamResponse as lovableResponse,
  ConfigurationError,
  AuthenticationError,
  RateLimitError,
  OperationFailedError,
} from "@lovable.dev/ai-gateway";

type Request = Parameters<typeof lovableResponse>[0];
type Options = Parameters<typeof lovableResponse>[1];
type TextEvent =
  | { type: "response.output_text.delta"; delta: string }
  | { type: "response.incomplete"; response: { incomplete_details?: unknown; usage?: unknown } };
type Part = { text: string } | { inlineData: { mimeType: string; data: string } };

function contentParts(content: unknown): Part[] {
  if (typeof content === "string") return [{ text: content }];
  if (!Array.isArray(content)) throw new ConfigurationError("Unsupported AI message content.");
  return content.flatMap((part): Part[] => {
    if (part.type === "input_text" && typeof part.text === "string") return [{ text: part.text }];
    const data = part.type === "input_image" ? part.image_url : part.file_data;
    const match =
      typeof data === "string" &&
      /^data:(image\/(?:png|jpeg|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/.exec(data);
    if (!match)
      throw new ConfigurationError("Only validated inline study attachments are supported.");
    return [{ inlineData: { mimeType: match[1]!, data: match[2]! } }];
  });
}

/** The configured provider. Anything unrecognised is refused rather than sent somewhere else. */
export function aiProvider(): "lovable" | "gemini" {
  const provider = process.env["AI_PROVIDER"] || "lovable";
  if (provider !== "lovable" && provider !== "gemini")
    throw new ConfigurationError("Unknown AI_PROVIDER setting.");
  return provider;
}

/** The Gemini credential, released only after the owner's free-tier confirmation. */
export function geminiKey(): string {
  const key = process.env["GEMINI_API_KEY"];
  if (!key) throw new ConfigurationError("GEMINI_API_KEY is missing from the server environment.");
  // This acknowledgement records the owner's billing check. Google controls the actual tier.
  if (process.env["GEMINI_FREE_TIER_CONFIRMED"] !== "true")
    throw new ConfigurationError("Confirm the Google project's free tier before enabling Gemini.");
  return key;
}

/** Server-only provider routing. Failed Gemini requests never switch to a paid provider. */
export async function streamResponse(
  request: Request,
  options?: Options,
): Promise<AsyncIterable<TextEvent>> {
  if (aiProvider() === "lovable") {
    const stream = await lovableResponse(request, options);
    return (async function* () {
      for await (const event of stream) {
        if (event.type === "response.output_text.delta")
          yield { type: event.type, delta: event.delta };
        if (event.type === "response.incomplete")
          yield { type: event.type, response: event.response };
      }
    })();
  }
  const key = geminiKey();
  const model = process.env["GEMINI_MODEL"] || "gemini-3.5-flash-lite";
  if (model !== "gemini-3.5-flash-lite")
    throw new ConfigurationError(
      "This deployment only enables the reviewed free-tier Gemini model.",
    );
  const messages =
    typeof request.input === "string" ? [{ role: "user", content: request.input }] : request.input;
  if (!Array.isArray(messages)) throw new ConfigurationError("AI messages are required.");
  const format = request.text?.format;
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      signal: options?.signal
        ? AbortSignal.any([options.signal, AbortSignal.timeout(90_000)])
        : AbortSignal.timeout(90_000),
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: request.instructions || "You are a dental education assistant." }],
        },
        contents: messages.map((message) => {
          if (
            !("role" in message) ||
            !("content" in message) ||
            !["user", "assistant"].includes(message.role)
          )
            throw new ConfigurationError("Unsupported AI message role.");
          return {
            role: message.role === "assistant" ? "model" : "user",
            parts: contentParts(message.content),
          };
        }),
        generationConfig: {
          maxOutputTokens: 8192,
          ...(format?.type === "json_schema"
            ? { responseMimeType: "application/json", responseJsonSchema: format.schema }
            : {}),
        },
      }),
    },
  );
  // Never log the provider response body, key, or learner's study material.
  if (response.status === 401 || response.status === 403)
    throw new AuthenticationError(
      "Gemini access was denied. Check the server credential and project eligibility.",
    );
  if (response.status === 429)
    throw new RateLimitError(
      "Gemini free quota is temporarily exhausted. Wait and retry; billing was not enabled by the app.",
    );
  if (!response.ok)
    throw new OperationFailedError(`Gemini request failed (HTTP ${response.status}).`);
  const result = (await response.json()) as {
    candidates?: {
      finishReason?: string;
      content?: { parts?: { text?: string; thought?: boolean }[] };
    }[];
  };
  const candidate = result.candidates?.[0];
  if (candidate?.finishReason !== "STOP")
    throw new OperationFailedError("Gemini did not return a complete, usable educational answer.");
  const text = candidate.content?.parts
    ?.filter((part) => !part.thought)
    .map((part) => part.text || "")
    .join("");
  if (!text?.trim()) throw new OperationFailedError("Gemini returned no answer. Please retry.");
  return (async function* () {
    yield { type: "response.output_text.delta" as const, delta: text };
  })();
}
