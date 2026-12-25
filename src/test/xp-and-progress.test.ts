import { describe, expect, it } from "vitest";
import {
  DEFAULT_LEVEL_THRESHOLDS,
  DEFAULT_XP_RULES,
  assessmentScore,
  buildMyClinicalCases,
  computeLeaderboardScore,
  computeStudentXp,
  resolveLevel,
} from "@/lib/xp";

describe("XP rules and duplicate prevention", () => {
  it("keeps missing and invalid scores unscored, while preserving zero", () => {
    for (const value of [null, undefined, "", " ", "invalid", NaN, Infinity, false])
      expect(assessmentScore(value)).toBeNull();
    expect(assessmentScore(0)).toBe(0);
    expect(assessmentScore("84.7")).toBe(84.7);
  });
  it("does not award XP for uncompleted or unscored attempts", () => {
    const res = computeStudentXp([
      {
        id: "enc-open",
        case_id: "case-1",
        title: "Endo case",
        status: "Active",
        attempt: 1,
        created_at: "2026-12-20T10:00:00.000Z",
        completed_at: null,
        score: null,
        review: null,
        clinical_rating: null,
      },
    ]);
    expect(res.totalXp).toBe(0);
    expect(res.transactions).toHaveLength(0);
    expect(res.level.level).toBe(1);
    expect(res.level.title).toBe("Beginner");
  });

  it("awards completion once per case, excellent bonus once, and improvement bonus on higher repeat scores", () => {
    const res = computeStudentXp(
      [
        {
          id: "e1",
          case_id: "case-1",
          title: "Case 1",
          status: "Completed",
          attempt: 1,
          created_at: "2026-12-20T10:00:00.000Z",
          completed_at: "2026-12-20T10:30:00.000Z",
          score: 65,
          review: "Doctor Reviewed",
          clinical_rating: null,
        },
        // Exact duplicate encounter record must not double-award XP
        {
          id: "e1",
          case_id: "case-1",
          title: "Case 1",
          status: "Completed",
          attempt: 1,
          created_at: "2026-12-20T10:00:00.000Z",
          completed_at: "2026-12-20T10:30:00.000Z",
          score: 65,
          review: "Doctor Reviewed",
          clinical_rating: null,
        },
        // Repeat attempt with improvement + excellent bonus (92)
        {
          id: "e2",
          case_id: "case-1",
          title: "Case 1",
          status: "Completed",
          attempt: 2,
          created_at: "2026-12-21T10:00:00.000Z",
          completed_at: "2026-12-21T10:30:00.000Z",
          score: 92,
          review: "Auto Assessed",
          clinical_rating: null,
        },
        // Another repeat attempt with lower score awards no extra XP
        {
          id: "e3",
          case_id: "case-1",
          title: "Case 1",
          status: "Completed",
          attempt: 3,
          created_at: "2026-12-22T10:00:00.000Z",
          completed_at: "2026-12-22T10:30:00.000Z",
          score: 90,
          review: "Auto Assessed",
          clinical_rating: null,
        },
      ],
      DEFAULT_XP_RULES,
    );

    // 50 (completion once) + 30 (excellent once) + 15 (improvement e2) = 95
    expect(res.totalXp).toBe(95);
    expect(res.transactions.map((t) => t.eventId)).toEqual([
      "xp:improve:e2",
      "xp:excellent:case-1",
      "xp:case_complete:case-1",
    ]);
  });

  it("resolves all 10 levels and caps cleanly at level 10", () => {
    expect(resolveLevel(0, DEFAULT_LEVEL_THRESHOLDS).level.level).toBe(1);
    expect(resolveLevel(100, DEFAULT_LEVEL_THRESHOLDS).level.level).toBe(2);
    expect(resolveLevel(250, DEFAULT_LEVEL_THRESHOLDS).level.level).toBe(3);
    const mid = resolveLevel(175, DEFAULT_LEVEL_THRESHOLDS);
    expect(mid.progressPercent).toBe(50);
    expect(mid.xpToNext).toBe(75);
    const max = resolveLevel(9999, DEFAULT_LEVEL_THRESHOLDS);
    expect(max.level.level).toBe(10);
    expect(max.nextLevel).toBeNull();
    expect(max.progressPercent).toBe(100);
    expect(max.xpToNext).toBe(0);
  });
});

describe("My Clinical Cases aggregation and leaderboard scoring", () => {
  it("groups multiple attempts per case and preserves communication and reasoning", () => {
    const rows = buildMyClinicalCases([
      {
        id: "a1",
        case_id: "c1",
        title: "Pulpitis",
        specialty: "Endodontics",
        status: "Completed",
        attempt: 1,
        created_at: "2026-12-20T10:00:00.000Z",
        completed_at: "2026-12-20T10:20:00.000Z",
        score: 60,
        review: "Doctor Reviewed",
        clinical_rating: null,
        communication_percent: 50,
        reasoning_percent: 45,
      },
      {
        id: "a2",
        case_id: "c1",
        title: "Pulpitis",
        specialty: "Endodontics",
        status: "Completed",
        attempt: 2,
        created_at: "2026-12-21T10:00:00.000Z",
        completed_at: "2026-12-21T10:20:00.000Z",
        score: 84,
        review: "Auto Assessed",
        clinical_rating: "Satisfactory",
        communication_percent: 80,
        reasoning_percent: 78,
      },
    ]);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      caseId: "c1",
      specialty: "Endodontics",
      attemptCount: 2,
      latestScore: 84,
      bestScore: 84,
      communicationPercent: 80,
      reasoningPercent: 78,
      needsImprovement: false,
      latestEncounterId: "a2",
    });
  });

  it("rewards quality and reasoning over raw repetition", () => {
    const strong = computeLeaderboardScore({
      averageScore: 90,
      reasoningPercent: 88,
      uniqueCasesCompleted: 6,
      improvementBonusCount: 2,
      consistencyPercent: 85,
    });
    const spammy = computeLeaderboardScore({
      averageScore: 55,
      reasoningPercent: 40,
      uniqueCasesCompleted: 10,
      improvementBonusCount: 0,
      consistencyPercent: 30,
    });
    expect(strong).toBeGreaterThan(spammy);
  });
});
