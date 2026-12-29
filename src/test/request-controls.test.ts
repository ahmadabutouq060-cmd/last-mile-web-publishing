// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_HINTS } from "@/lib/clinical";

const state = vi.hoisted(() => ({
  hints: 0,
  profile: { data: null as unknown, error: null as unknown },
  clinician: true,
  image: vi.fn(),
  guide: vi.fn(),
}));

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from(table: string) {
      const rows = () => {
        if (table === "encounters")
          return {
            id: "e",
            user_id: "student",
            case_id: "c",
            case_version: 1,
            status: "Active",
            mode: "Guided",
            is_preview: false,
            language: "en",
          };
        if (table === "clinical_cases")
          return { status: "Published", version: 1, specialty: "Endodontics" };
        if (table === "patient_facts")
          return {
            identity: { name: "Test Patient", age: 30, chiefComplaint: "Pain" },
            personality: "",
            personality_type: "calm",
            voice: "Kore",
            facts: [],
          };
        if (table === "profiles") return { university_id: "u", status: "active" };
        if (table === "encounter_actions")
          return Array.from({ length: state.hints }, () => ({
            kind: "hint",
            description: "Hint",
            details: {},
          }));
        if (table === "clinical_keys") return null;
        return [];
      };
      const chain: Record<string, unknown> = {};
      for (const name of ["select", "eq", "order", "limit"]) chain[name] = () => chain;
      chain["insert"] = async () => {
        state.hints++;
        return { error: null };
      };
      chain["maybeSingle"] = async () =>
        table === "profiles" ? state.profile : { data: rows(), error: null };
      chain["then"] = (resolve: (value: unknown) => unknown) =>
        resolve({ data: rows(), error: null });
      return chain;
    },
  },
}));
vi.mock("@/lib/clinical-ai.server", () => ({
  AiError: class extends Error {},
  guideHint: state.guide,
  draftJson: vi.fn(),
  patientTurn: vi.fn(),
  judgeChecklists: vi.fn(),
  speak: vi.fn(),
  transcribe: vi.fn(),
}));
vi.mock("@lovable.dev/ai-gateway", async (original) => ({
  ...(await original<object>()),
  generateImage: state.image,
}));

import { assertActive, type Ctx } from "@/lib/account.server";
import { generatePatientPortrait } from "@/lib/casework.server";
import { requestHint } from "@/lib/encounter.server";
import { REQUEST_LIMITS, withRequestLimit } from "@/lib/request-limits.server";

const ctx = {
  userId: "student",
  supabase: { rpc: async () => ({ data: state.clinician, error: null }) },
} as unknown as Ctx;
const ask = () => requestHint(ctx, { id: "e", question: "What next?" });

beforeEach(() => {
  vi.clearAllMocks();
  state.hints = 0;
  state.clinician = true;
  state.profile = { data: { university_id: "u", status: "active" }, error: null };
  state.guide.mockImplementation(async () => {
    await new Promise((done) => setTimeout(done, 5));
    return "Ask about duration.";
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("hint cap", () => {
  it("cannot be passed by simultaneous requests in one process", async () => {
    state.hints = MAX_HINTS - 1;
    const results = await Promise.allSettled([ask(), ask(), ask(), ask(), ask()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(state.hints).toBe(MAX_HINTS);
    expect(state.guide).toHaveBeenCalledTimes(1);
    await expect(ask()).rejects.toThrow(`all ${MAX_HINTS} hints`);
  });
});

describe("per-user request limits", () => {
  it("limits one user's rate without affecting another, then recovers", async () => {
    vi.useFakeTimers();
    const run = async () => "ok";
    for (let i = 0; i < REQUEST_LIMITS.patient.perMinute; i++)
      await withRequestLimit("patient", "busy", run);
    await expect(withRequestLimit("patient", "busy", run)).rejects.toThrow("Too many requests");
    await expect(withRequestLimit("patient", "other", run)).resolves.toBe("ok");
    vi.advanceTimersByTime(60_000);
    await expect(withRequestLimit("patient", "busy", run)).resolves.toBe("ok");
  });

  it("releases the slot when a request fails", async () => {
    await expect(
      withRequestLimit("transcribe", "failing", async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    await expect(withRequestLimit("transcribe", "failing", async () => "ok")).resolves.toBe("ok");
  });
});

describe("account status", () => {
  it.each([
    ["a database error", { data: null, error: { message: "down" } }, "could not be confirmed"],
    ["a missing profile", { data: null, error: null }, "could not be confirmed"],
    ["a suspended profile", { data: { status: "suspended" }, error: null }, "suspended"],
  ])("refuses %s", async (_label, profile, message) => {
    state.profile = profile;
    await expect(assertActive("student")).rejects.toThrow(message);
  });

  it("allows an active profile", async () => {
    await expect(assertActive("student")).resolves.toBeUndefined();
  });
});

describe("portraits without a reviewed free tier", () => {
  const input = { age: 30, sex: "female" as const };

  it("checks the doctor role first", async () => {
    vi.stubEnv("AI_PROVIDER", "gemini");
    state.clinician = false;
    await expect(generatePatientPortrait(ctx, input)).rejects.toThrow("authorized doctors");
    expect(state.image).not.toHaveBeenCalled();
  });

  it("explains the restriction and calls no image provider on Gemini", async () => {
    vi.stubEnv("AI_PROVIDER", "gemini");
    await expect(generatePatientPortrait(ctx, input)).rejects.toThrow(
      "Upload a fictional portrait",
    );
    expect(state.image).not.toHaveBeenCalled();
  });
});
