import { describe, expect, it } from "vitest";
import { DEFAULT_RUBRIC, casePayloadSchema } from "@/lib/clinical";
import { summarizeCaseReadiness } from "@/lib/case-readiness";

const readyPayload = casePayloadSchema.parse({
  title: "Fictional case",
  title_ar: "حالة تعليمية",
  topic: "Dental pain",
  objectives: ["Take a history"],
  identity: {
    name: "Sara",
    name_ar: "سارة",
    age: 34,
    chiefComplaint: "Pain",
    chiefComplaint_ar: "ألم",
    portrait: "/test/fictional-patient.webp",
  },
  personality: "Calm and cooperative.",
  facts: ["medical", "medications", "allergies", "hpi", "pain"].map((category) => ({
    id: category,
    category,
    topic: category,
    answer: "Documented after asking.",
    answer_ar: "موثق بعد السؤال.",
  })),
  examinations: [
    {
      id: "cold",
      name: "Cold test",
      result: "Brief response",
      result_ar: "استجابة قصيرة",
      image_path: "/test/fictional-case-image.webp",
    },
  ],
  pulpal_diagnosis: "Normal pulp",
  apical_diagnosis: "Normal apical tissues",
  differentials: ["Alternative"],
  reasoning: "Reasoning for this fictional case.",
  treatment_plan: "A suitable educational plan.",
  references: [{ text: "Verified source", verified: true }],
  rubric: DEFAULT_RUBRIC.map((category) => ({
    ...category,
    items: ["history", "examination"].includes(category.key)
      ? []
      : [{ id: category.key, text: "A specific observable criterion." }],
  })),
});

describe("summarizeCaseReadiness", () => {
  it("returns the compact ready state for a complete case", () => {
    expect(summarizeCaseReadiness(readyPayload)).toMatchObject({
      ready: true,
      blockerCount: 0,
      blockers: [],
      missing: [],
    });
  });
  it("tags missing Arabic, references, images and required history facts", () => {
    const blocked = {
      ...readyPayload,
      title_ar: "",
      identity: { ...readyPayload.identity, portrait: "" },
      examinations: readyPayload.examinations.map((exam) => ({ ...exam, image_path: "" })),
      references: [],
      facts: readyPayload.facts.filter(
        (f) => !["medical", "medications", "allergies"].includes(f.category),
      ),
    };
    const summary = summarizeCaseReadiness(blocked);
    expect(summary.ready).toBe(false);
    expect(summary.missing).toEqual(
      expect.arrayContaining([
        "arabic",
        "references",
        "medical",
        "medications",
        "allergies",
        "patient_image",
        "case_image",
      ]),
    );
  });
});
