import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ insertError: null as { code?: string } | null }));

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: () => ({
      insert: async () => ({ error: state.insertError }),
    }),
  },
}));
vi.mock("@/lib/account.server", () => ({
  requireAdmin: vi.fn(),
  requireClinician: vi.fn(),
  requireUniversity: vi.fn(),
}));
vi.mock("@/lib/provision.server", () => ({ audit: vi.fn() }));

import {
  HELP_STATUSES,
  helpRequestCreateSchema,
  helpStatusUpdateSchema,
  leaderboardSettingsSchema,
  xpRuleUpdateSchema,
} from "@/lib/additive-db";
import { resolveAssignedDoctor } from "@/lib/help.server";
import { gradeChallengeAnswer } from "@/lib/challenges.server";
import { recordXpTransaction } from "@/lib/xp.server";

beforeEach(() => {
  state.insertError = null;
});

describe("Supervisor help doctor routing", () => {
  it("picks active doctor and falls back to null (university admin) when none assigned", () => {
    expect(
      resolveAssignedDoctor([
        { doctor_id: "doc-old", ended_at: "2026-10-01T00:00:00Z" },
        { doctor_id: "doc-active", ended_at: null },
      ]),
    ).toBe("doc-active");

    expect(
      resolveAssignedDoctor([{ doctor_id: "doc-old", ended_at: "2026-10-01T00:00:00Z" }]),
    ).toBeNull();
    expect(resolveAssignedDoctor([])).toBeNull();
  });
});

describe("Daily challenge server-side grading", () => {
  it("normalizes whitespace/case and supports accepted answer variants", () => {
    expect(
      gradeChallengeAnswer("  Irreversible   Pulpitis ", { answer: "irreversible pulpitis" }),
    ).toBe(true);
    expect(
      gradeChallengeAnswer("SIP", {
        answer: "Symptomatic irreversible pulpitis",
        accepted: ["SIP"],
      }),
    ).toBe(true);
    expect(
      gradeChallengeAnswer("Reversible pulpitis", { answer: "Symptomatic irreversible pulpitis" }),
    ).toBe(false);
    expect(gradeChallengeAnswer("   ", { answer: "" })).toBe(false);
  });
});

describe("Persistent XP transaction idempotency", () => {
  it("ignores non-positive XP and treats unique violation (23505) as duplicate without throwing", async () => {
    expect(
      await recordXpTransaction({
        universityId: "u1",
        studentId: "s1",
        eventId: "xp:zero",
        eventKind: "approved_quiz",
        xpAmount: 0,
        reason: "Zero",
      }),
    ).toEqual({ awarded: false, duplicate: false });

    expect(
      await recordXpTransaction({
        universityId: "u1",
        studentId: "s1",
        eventId: "xp:first",
        eventKind: "case_completion",
        xpAmount: 50,
        reason: "Completed",
      }),
    ).toEqual({ awarded: true, duplicate: false });

    state.insertError = { code: "23505" };
    expect(
      await recordXpTransaction({
        universityId: "u1",
        studentId: "s1",
        eventId: "xp:first",
        eventKind: "case_completion",
        xpAmount: 50,
        reason: "Duplicate",
      }),
    ).toEqual({ awarded: false, duplicate: true });
  });
});

describe("Additive validation schemas and answer-key isolation", () => {
  it("validates XP rules, leaderboard settings, and help statuses", () => {
    expect(
      xpRuleUpdateSchema.safeParse({ eventKind: "case_completion", xpAmount: 50 }).success,
    ).toBe(true);
    expect(
      xpRuleUpdateSchema.safeParse({ eventKind: "case_completion", xpAmount: -5 }).success,
    ).toBe(false);
    expect(
      xpRuleUpdateSchema.safeParse({ eventKind: "case_completion", xpAmount: 1001 }).success,
    ).toBe(false);
    expect(
      leaderboardSettingsSchema.safeParse({ enabled: true, showAcademicYear: false }).success,
    ).toBe(true);
    expect(HELP_STATUSES).toEqual(["Pending", "In Progress", "Answered", "Resolved"]);
    expect(
      helpRequestCreateSchema.safeParse({ question: "Need guidance on cold test result" }).success,
    ).toBe(true);
    expect(helpRequestCreateSchema.safeParse({ question: "Hi" }).success).toBe(false);
    expect(
      helpStatusUpdateSchema.safeParse({
        requestId: "11111111-1111-4111-8111-111111111111",
        status: "Resolved",
      }).success,
    ).toBe(true);
    expect(
      helpStatusUpdateSchema.safeParse({
        requestId: "11111111-1111-4111-8111-111111111111",
        status: "Closed",
      }).success,
    ).toBe(false);
  });

  it("ensures frontend Daily Challenges UI never queries daily_challenge_answer_keys directly", () => {
    const src = readFileSync(resolve(process.cwd(), "src/components/daily-challenges.tsx"), "utf8");
    expect(src).not.toMatch(/\.from\(\s*["']daily_challenge_answer_keys["']\s*\)/);
    expect(src).toContain("getDailyChallenges");
    expect(src).toContain("submitDailyChallenge");
  });
});
