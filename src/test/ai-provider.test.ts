import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { streamResponse } from "@/lib/ai-provider.server";

const request = {
  model: "openai/gpt-6.1-sol" as const,
  instructions: "Teach dental students safely.",
  input: "Explain pulpitis.",
};
const fetchMock = vi.fn();
beforeEach(() => {
  vi.stubEnv("AI_PROVIDER", "gemini");
  vi.stubEnv("GEMINI_API_KEY", "test-only-not-a-real-key");
  vi.stubEnv("GEMINI_MODEL", "gemini-3.5-flash-lite");
  vi.stubEnv("GEMINI_FREE_TIER_CONFIRMED", "true");
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("direct Gemini educational requests", () => {
  it("preserves instructions, structured schema and trusted assistant turns", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            { finishReason: "STOP", content: { parts: [{ text: '{"answer":"approved"}' }] } },
          ],
        }),
      ),
    );
    const stream = await streamResponse({
      ...request,
      input: [
        { role: "user", content: "Question" },
        { role: "assistant", content: "Trusted prior answer" },
      ],
      text: {
        format: {
          type: "json_schema",
          name: "answer",
          strict: true,
          schema: {
            type: "object",
            properties: { answer: { type: "string" } },
            required: ["answer"],
            additionalProperties: false,
          },
        },
      },
    });
    const events = [];
    for await (const event of stream) events.push(event);
    expect(events).toEqual([
      { type: "response.output_text.delta", delta: '{"answer":"approved"}' },
    ]);
    const [url, options] = fetchMock.mock.calls[0]!;
    expect(url).not.toContain("test-only-not-a-real-key");
    const body = JSON.parse(options.body);
    expect(body.systemInstruction.parts[0].text).toBe(request.instructions);
    expect(body.contents[1].role).toBe("model");
    expect(body.generationConfig.responseJsonSchema.additionalProperties).toBe(false);
  });
  it("does not send a request until the free tier has been confirmed", async () => {
    vi.stubEnv("GEMINI_FREE_TIER_CONFIRMED", "false");
    await expect(streamResponse(request)).rejects.toThrow("free tier");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("rejects an unreviewed model before making a request", async () => {
    vi.stubEnv("GEMINI_MODEL", "paid-model");
    await expect(streamResponse(request)).rejects.toThrow("reviewed free-tier");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("does not retry or fall back when free quota is exhausted", async () => {
    fetchMock.mockResolvedValue(new Response("private provider error", { status: 429 }));
    await expect(streamResponse(request)).rejects.toThrow("free quota");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("rejects truncated or safety-blocked output", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [{ text: "partial" }] } }],
        }),
      ),
    );
    await expect(streamResponse(request)).rejects.toThrow("complete, usable");
  });
  it("keeps inline attachments and rejects external image URLs", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            { finishReason: "STOP", content: { parts: [{ text: "An educational image" }] } },
          ],
        }),
      ),
    );
    await streamResponse({
      ...request,
      input: [
        {
          role: "user",
          content: [
            { type: "input_image", image_url: "data:image/png;base64,YWJj", detail: "auto" },
          ],
        },
      ],
    });
    expect(
      JSON.parse(fetchMock.mock.calls[0]![1].body).contents[0].parts[0].inlineData.mimeType,
    ).toBe("image/png");
    fetchMock.mockReset();
    await expect(
      streamResponse({
        ...request,
        input: [
          {
            role: "user",
            content: [
              { type: "input_image", image_url: "https://example.com/private.png", detail: "auto" },
            ],
          },
        ],
      }),
    ).rejects.toThrow("inline study attachments");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
