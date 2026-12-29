// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const gateway = vi.hoisted(() => ({
  speech: vi.fn(),
  transcribe: vi.fn(),
  embed: vi.fn(),
}));
vi.mock("@lovable.dev/ai-gateway", async (original) => ({
  ...(await original<object>()),
  generateSpeech: gateway.speech,
  transcribeAudio: gateway.transcribe,
  generateEmbeddings: gateway.embed,
}));

import { AiError, embedTexts, speak, transcribe } from "@/lib/clinical-ai.server";

const fetchMock = vi.fn();
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const answer = (part: object) =>
  reply({ candidates: [{ finishReason: "STOP", content: { parts: [part] } }] });
const sent = (call = 0) => {
  const [url, init] = fetchMock.mock.calls[call] as [string, RequestInit];
  return {
    url,
    headers: init.headers as Record<string, string>,
    body: JSON.parse(String(init.body)),
  };
};
const recording = (type: string, size = 2048) => new Blob([new Uint8Array(size)], { type });

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("AI_PROVIDER", "gemini");
  vi.stubEnv("GEMINI_API_KEY", "test-only-not-a-real-key");
  vi.stubEnv("GEMINI_FREE_TIER_CONFIRMED", "true");
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("provider routing", () => {
  it("never calls the Lovable gateway when Gemini is selected", async () => {
    fetchMock.mockResolvedValue(answer({ text: '{"transcript":" It hurts. "}' }));
    expect(await transcribe(recording("audio/webm;codecs=opus"), "en")).toBe("It hurts.");
    const { url, headers, body } = sent();
    expect(url).toMatch(
      /generativelanguage\.googleapis\.com.*gemini-3\.5-flash-lite:generateContent$/,
    );
    expect(url).not.toContain("test-only");
    expect(headers["x-goog-api-key"]).toBe("test-only-not-a-real-key");
    expect(body.contents[0].parts[0].inlineData.mimeType).toBe("audio/webm");
    expect(gateway.transcribe).not.toHaveBeenCalled();
  });

  it("keeps the Lovable gateway when Lovable is selected", async () => {
    vi.stubEnv("AI_PROVIDER", "lovable");
    gateway.transcribe.mockResolvedValue({ text: "hello" });
    gateway.embed.mockResolvedValue({ data: [{ index: 0, embedding: [1] }] });
    gateway.speech.mockResolvedValue(new Blob(["a"], { type: "audio/wav" }));
    expect(await transcribe(recording("audio/webm"), "en")).toBe("hello");
    expect(await embedTexts(["a"])).toEqual([[1]]);
    expect((await speak("Hi", "Kore", "calm")).contentType).toBe("audio/wav");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["an unknown provider", "AI_PROVIDER", "other"],
    ["an unconfirmed free tier", "GEMINI_FREE_TIER_CONFIRMED", "false"],
    ["a missing key", "GEMINI_API_KEY", ""],
  ])("sends nothing anywhere with %s", async (_label, name, value) => {
    vi.stubEnv(name, value);
    await expect(speak("Hi", "Kore", "calm")).rejects.toThrow("not set up");
    await expect(embedTexts(["a"])).rejects.toThrow("not set up");
    await expect(transcribe(recording("audio/webm"), "en")).rejects.toThrow("not set up");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(gateway.speech).not.toHaveBeenCalled();
  });
});

describe("safe errors", () => {
  it.each([
    [429, "busy"],
    [403, "not set up"],
    [500, "could not answer"],
  ])("reports HTTP %i without the provider's response body", async (status, message) => {
    fetchMock.mockResolvedValue(reply({ error: "PRIVATE learner words" }, status));
    const failure = await transcribe(recording("audio/webm"), "en").catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(AiError);
    expect((failure as Error).message).toContain(message);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("PRIVATE");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("turns a timeout into a safe message and bounds every request", async () => {
    fetchMock.mockRejectedValue(new DOMException("secret detail", "TimeoutError"));
    await expect(speak("Hi", "Kore", "calm")).rejects.toThrow("could not answer");
    expect((fetchMock.mock.calls[0]![1] as RequestInit).signal).toBeInstanceOf(AbortSignal);
  });
});

describe("audio", () => {
  it.each([
    ["audio/mp4", "audio/m4a"],
    ["audio/ogg;codecs=opus", "audio/ogg"],
  ])("sends a %s recording as %s", async (type, expected) => {
    fetchMock.mockResolvedValue(answer({ text: '{"transcript":""}' }));
    expect(await transcribe(recording(type), "ar")).toBe("");
    expect(sent().body.contents[0].parts[0].inlineData.mimeType).toBe(expected);
  });

  it("refuses unsupported and oversized recordings before sending", async () => {
    await expect(transcribe(recording("video/webm"), "en")).rejects.toThrow(AiError);
    await expect(transcribe(recording("audio/webm", 9 * 1024 * 1024), "en")).rejects.toThrow(
      AiError,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("passes a WAV reply through and sends the style apart from the spoken words", async () => {
    const wav = Buffer.from("RIFF0000WAVEfmt ").toString("base64");
    fetchMock.mockResolvedValue(answer({ inlineData: { mimeType: "audio/wav", data: wav } }));
    expect(await speak("My tooth hurts.", "Kore", "anxious")).toEqual({
      contentType: "audio/wav",
      base64: wav,
    });
    expect(sent().url).toContain("gemini-3.8-flash-tts:generateContent");
    expect(sent().body.contents[0].parts[0]).toEqual({
      text: "My tooth hurts.",
      speech_metadata: { style: "in a tense, slightly worried voice" },
    });
  });

  it("adds a correct WAV header to raw PCM", async () => {
    const pcm = Buffer.from([1, 0, 2, 0]);
    fetchMock.mockResolvedValue(
      answer({
        inlineData: { mimeType: "audio/L16;codec=pcm;rate=16000", data: pcm.toString("base64") },
      }),
    );
    const out = Buffer.from((await speak("Hi", "Kore", "calm")).base64, "base64");
    expect(out.subarray(0, 4).toString()).toBe("RIFF");
    expect(out.readUInt32LE(4)).toBe(40);
    expect(out.readUInt32LE(24)).toBe(16_000);
    expect(out.readUInt32LE(40)).toBe(4);
    expect(out.subarray(44)).toEqual(pcm);
  });

  it("refuses audio in an unknown format", async () => {
    fetchMock.mockResolvedValue(
      answer({ inlineData: { mimeType: "audio/mystery", data: "AAAA" } }),
    );
    await expect(speak("Hi", "Kore", "calm")).rejects.toThrow(AiError);
  });
});

describe("embeddings", () => {
  const vector = (first: number) => [first, ...new Array<number>(3071).fill(0)];

  it("returns 3072 numbers per text, in order, at most four requests at once", async () => {
    let active = 0;
    let most = 0;
    fetchMock.mockImplementation(async (_url: string, init: RequestInit) => {
      most = Math.max(most, ++active);
      const n = Number(JSON.parse(String(init.body)).content.parts[0].text);
      await new Promise((done) => setTimeout(done, 10 - n));
      active--;
      return reply({ embedding: { values: vector(n) } });
    });
    const out = await embedTexts(["0", "1", "2", "3", "4", "5"]);
    expect(out.map((v) => v[0])).toEqual([0, 1, 2, 3, 4, 5]);
    expect(most).toBe(4);
    expect(sent().url).toContain("gemini-embedding-2:embedContent");
    expect(sent().body.outputDimensionality).toBe(3072);
  });

  it("rejects a vector that would not fit the database column", async () => {
    fetchMock.mockResolvedValue(reply({ embedding: { values: [1, 2, 3] } }));
    await expect(embedTexts(["a"])).rejects.toThrow("not set up");
  });
});
