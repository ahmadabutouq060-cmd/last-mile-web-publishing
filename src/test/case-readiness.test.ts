import { describe, expect, it } from "vitest";
import { DEFAULT_RUBRIC, casePayloadSchema } from "@/lib/clinical";
import {
  assessmentProblems,
  caseImageExtension,
  caseTransitionErrorMessage,
  publicationProblems,
} from "@/lib/case-readiness";
const complete = casePayloadSchema.parse({
  title: "Fictional teaching case",
  title_ar: "حالة تعليمية خيالية",
  specialty: "Endodontics",
  topic: "Pain history",
  objectives: ["Ask a focused history"],
  identity: {
    name: "Noor",
    name_ar: "نور",
    age: 23,
    chiefComplaint: "A fictional complaint.",
    chiefComplaint_ar: "شكوى خيالية.",
    portrait: "/test/fictional-patient.webp",
  },
  personality: "Calm and cooperative.",
  facts: ["medical", "medications", "allergies", "hpi", "pain"].map((category) => ({
    id: category,
    category,
    topic: category,
    answer: "Not recorded; ask the supervising doctor.",
    answer_ar: "غير مسجل؛ اسأل الطبيب المشرف.",
  })),
  examinations: [
    {
      id: "cold",
      name: "Cold test",
      result: "A predefined educational result.",
      result_ar: "نتيجة تعليمية محددة مسبقًا.",
      image_path: "/test/fictional-case-image.webp",
    },
  ],
  pulpal_diagnosis: "Fictional teaching key",
  apical_diagnosis: "Fictional teaching key",
  differentials: ["A doctor-reviewed alternative"],
  reasoning: "A doctor-reviewed rationale.",
  treatment_plan: "A doctor-reviewed educational plan.",
  references: [{ text: "A source verified by the author", verified: true }],
  rubric: DEFAULT_RUBRIC.map((r) => ({
    ...r,
    items: ["history", "examination"].includes(r.key)
      ? []
      : [{ id: r.key, text: "An observable statement." }],
  })),
});
describe("Case readiness before publication and grading", () => {
  it("accepts an author-completed bilingual case without inventing medical facts", () => {
    expect(publicationProblems(complete)).toEqual([]);
  });
  it("requires a patient portrait and at least one case image before publication", () => {
    const problems = publicationProblems({
      ...complete,
      identity: { ...complete.identity, portrait: "" },
      examinations: complete.examinations.map((exam) => ({ ...exam, image_path: "" })),
    });
    expect(problems.some((problem) => problem.includes("fictional patient portrait"))).toBe(true);
    expect(problems.some((problem) => problem.includes("doctor-reviewed case image"))).toBe(true);
  });
  it("blocks the incomplete legacy rubric before the final answer is locked", () => {
    expect(assessmentProblems(DEFAULT_RUBRIC)).toHaveLength(5);
  });
  it("requires doctor-verified sources and medical/medication/allergy information for publication", () => {
    const problems = publicationProblems({
      ...complete,
      references: [{ text: "AI suggested book", verified: false }],
      facts: complete.facts.filter((f) => f.category !== "allergies"),
    });
    expect(problems.some((p) => p.includes("source"))).toBe(true);
    expect(problems.some((p) => p.includes("allergies"))).toBe(true);
  });
  it("does not allow an incomplete Arabic examination result through publication", () => {
    const problems = publicationProblems({
      ...complete,
      examinations: complete.examinations.map((e) => ({ ...e, result_ar: "" })),
    });
    expect(problems.some((p) => p.includes("Arabic"))).toBe(true);
  });
  it("rejects duplicate checklist item IDs and invalid totals", () => {
    expect(
      assessmentProblems([
        {
          key: "reasoning",
          category: "Reasoning",
          weight: 90,
          criteria: "",
          items: [
            { id: "a", text: "one" },
            { id: "a", text: "two" },
          ],
        },
      ]),
    ).toHaveLength(2);
  });
});

describe("Case media upload validation", () => {
  it("allows only safe raster image MIME types with fixed extensions", () => {
    expect(caseImageExtension("image/png")).toBe("png");
    expect(caseImageExtension("image/jpeg")).toBe("jpg");
    expect(caseImageExtension("image/webp")).toBe("webp");
    expect(caseImageExtension("image/svg+xml")).toBeNull();
    expect(caseImageExtension("image/gif")).toBeNull();
    expect(caseImageExtension("text/html")).toBeNull();
    expect(caseImageExtension("")).toBeNull();
  });
});

describe("Case transition error messages", () => {
  it("preserves actionable permission and workflow messages while hiding internal errors", () => {
    expect(
      caseTransitionErrorMessage("Your account is not permitted to approve or publish cases"),
    ).toBe("Your account is not permitted to approve or publish cases");
    expect(caseTransitionErrorMessage("Doctor access required")).toBe("Doctor access required");
    expect(caseTransitionErrorMessage("The case is incomplete")).toBe("The case is incomplete");
    expect(caseTransitionErrorMessage("Case changed; review the latest version")).toBe(
      "Case changed; review the latest version",
    );
    expect(caseTransitionErrorMessage("duplicate key value violates unique constraint")).toBe(
      "Unable to record this decision. Refresh to check the latest case version.",
    );
  });
});
