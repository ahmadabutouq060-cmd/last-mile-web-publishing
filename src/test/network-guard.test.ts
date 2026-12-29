// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { streamResponse } from "@/lib/ai-provider.server";
import { takeBlockedRequests } from "./network-guard";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const request = { model: "openai/gpt-6.1-sol" as const, input: "Explain pulpitis." };

describe("unit test network guard", () => {
  it("blocks a live Gemini request without exposing its path or query", async () => {
    vi.stubEnv("AI_PROVIDER", "gemini");
    vi.stubEnv("GEMINI_API_KEY", "test-only-not-a-real-key");
    vi.stubEnv("GEMINI_MODEL", "gemini-3.5-flash-lite");
    vi.stubEnv("GEMINI_FREE_TIER_CONFIRMED", "true");
    await expect(streamResponse(request)).rejects.toThrow(
      "Blocked a real network request from a unit test",
    );
    expect(takeBlockedRequests()).toEqual(["https://generativelanguage.googleapis.com"]);
  });

  it("is restored after a test removes its own fetch stub", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("stubbed")));
    await expect(fetch("https://example.com")).resolves.toBeInstanceOf(Response);
    vi.unstubAllGlobals();
    await expect(fetch("https://example.com/private?key=secret")).rejects.toThrow(
      "to https://example.com.",
    );
    expect(takeBlockedRequests()).toEqual(["https://example.com"]);
  });
});
