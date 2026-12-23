import { describe, expect, it } from "vitest";
import { diffAttemptReports } from "@/lib/attempt-diff";
import type { AssessmentReport } from "@/lib/clinical";

const report = (
  total: number,
  score: number,
  verdict: "met" | "partial" | "not_met",
): AssessmentReport => ({
  version: 2,
  total,
  level: "Developing",
  summary: "",
  strengths: [],
  weaknesses: [],
  missed: [],
  incorrect: [],
  recommendations: [],
  coverage: { history: { covered: score, total: 5 } },
  mode: "Independent",
  hints: 0,
  teaching: null,
  categories: [
    {
      key: "history",
      category: "History",
      score,
      maximum: 20,
      explanation: "",
      evidence: [],
      expected: "",
      advice: "",
      items: [{ id: "ask", text: "Ask about onset", verdict, evidence: "" }],
    },
  ],
});

describe("diffAttemptReports", () => {
  it("compares scores, checklist transitions, exams, coverage and case versions", () => {
    const diff = diffAttemptReports(
      { case_version: 1, report: report(70, 10, "partial"), examinations: ["cold", "bite"] },
      { case_version: 2, report: report(74.5, 15, "met"), examinations: ["cold", "probing"] },
    );
    expect(diff.totalDelta).toBe(4.5);
    expect(diff.categories[0]?.items.improved).toEqual(["Ask about onset"]);
    expect(diff.addedExams).toEqual(["probing"]);
    expect(diff.removedExams).toEqual(["bite"]);
    expect(diff.versionChanged).toBe(true);
  });
});
