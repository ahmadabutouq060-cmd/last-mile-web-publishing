import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {} }));
import { tutorInstructions } from "@/lib/doctor.server";
import { STARTER_CASES } from "@/lib/starter-cases.server";
import { validateCasePayload } from "@/lib/clinical";

describe("dental teaching safeguards", () => {
  it("keeps sensibility distinct from perfusion in the actual assistant instructions", () => {
    const prompt = tutorInstructions({
      messages: [{ role: "user", content: "Cold test?" }],
      mode: "clinical",
      level: "bds",
    });
    expect(prompt).toContain("SENSIBILITY (neural response)");
    expect(prompt).toContain("VITALITY (vascular perfusion)");
    expect(prompt).toContain("No single cold-test duration establishes histology");
    expect(prompt).toContain("Clinical reasoning coach mode");
    expect(prompt).toContain("Never reveal protected DENTBRIDGE case answers");
  });
  it("preserves quiz boundaries and includes uncertainty and sourced teaching examples", () => {
    const prompt = tutorInstructions({
      messages: [{ role: "user", content: "Quiz me" }],
      mode: "quiz",
    });
    expect(prompt).toContain("do not reveal the answer");
    expect(prompt).toContain("Few-shot teaching examples");
    expect(prompt).toContain("not every future statement");
    expect(prompt).toContain("qualified supervision");
  });
  it("keeps the reused synthetic cases structurally valid with scripted examinations", () => {
    for (const item of STARTER_CASES.slice(0, 2)) {
      expect(validateCasePayload(item.payload)).toEqual([]);
      expect(item.payload.examinations.length).toBeGreaterThan(0);
      expect(item.payload.facts.some((fact) => fact.category === "allergies")).toBe(true);
    }
  });
});
