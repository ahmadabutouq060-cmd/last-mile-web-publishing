import { describe, expect, it } from "vitest";
import { validateCasePayload, rubricTotal } from "@/lib/clinical";
import { publicationProblems } from "@/lib/case-readiness";
import { STARTER_CASES } from "@/lib/starter-cases.server";
import { PLANNED_CASES } from "@/lib/planned-cases";

describe("competition starter case pack", () => {
  it("contains five schema-valid bilingual drafts with complete 100-point rubrics", () => {
    expect(STARTER_CASES).toHaveLength(5);
    for (const { code, payload } of STARTER_CASES) {
      expect(code).toMatch(/^DB-/);
      expect(validateCasePayload(payload)).toEqual([]);
      expect(rubricTotal(payload.rubric)).toBe(100);
      expect(payload.facts.every((item) => item.answer_ar.trim())).toBe(true);
      expect(payload.examinations.every((item) => item.result_ar.trim())).toBe(true);
      expect(payload.references.length).toBeGreaterThan(0);
    }
  });

  it("keeps every starter case blocked from publication until a doctor verifies a source", () => {
    for (const { payload } of STARTER_CASES) {
      expect(payload.references.every((item) => !item.verified)).toBe(true);
      expect(
        publicationProblems(payload).some((problem) =>
          problem.includes("Verify at least one real source"),
        ),
      ).toBe(true);
    }
  });

  it("lists the other fifteen planned cases without making them attemptable", () => {
    expect(PLANNED_CASES).toHaveLength(15);
    expect(new Set(PLANNED_CASES.map(({ id }) => id)).size).toBe(15);
    expect(new Set<string>(PLANNED_CASES.map(({ id }) => id)).has("DB-ENDO-001")).toBe(false);
  });

  it("keeps critical infection and oral-lesion safety points in the faculty keys", () => {
    const ulcer = STARTER_CASES.find(({ code }) => code === "DB-OM-004")!.payload;
    const infection = STARTER_CASES.find(({ code }) => code === "DB-URG-005")!.payload;
    expect(ulcer.critical_findings.join(" ")).toMatch(/urgent referral/i);
    expect(ulcer.diagnosis).toMatch(/without histopathology/i);
    expect(infection.critical_findings.join(" ")).toMatch(/airway/i);
    expect(infection.treatment_plan).toMatch(/source control/i);
  });
});
