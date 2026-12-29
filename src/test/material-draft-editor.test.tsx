import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { casePayloadSchema } from "@/lib/clinical";

// An in-memory database: what the generator writes is what the editor reads.
const db = vi.hoisted(() => ({
  tables: {} as Record<string, Record<string, unknown>[]>,
  facts: 2,
}));
const client = vi.hoisted(() => ({
  from(table: string) {
    const filters: [string, unknown][] = [];
    const rows = () =>
      (db.tables[table] ?? []).filter((row) => filters.every(([k, v]) => row[k] === v));
    const chain: Record<string, unknown> = {};
    for (const name of ["select", "order", "limit", "in"]) chain[name] = () => chain;
    chain["eq"] = (key: string, value: unknown) => {
      filters.push([key, value]);
      return chain;
    };
    chain["insert"] = (input: object | object[]) => {
      const added = [input].flat().map((row, i) => ({
        // Column defaults the generator relies on.
        ...(table === "clinical_cases" ? { id: "draft-1", version: 1, estimated_minutes: 20 } : {}),
        ...(table === "clinical_keys"
          ? {
              interpretation: "",
              radiographic_interpretation: "",
              follow_up: "",
              patient_education: "",
              critical_findings: [],
              negative_findings: [],
              common_mistakes: [],
              reading_list: [],
            }
          : {}),
        ...row,
        row: i,
      }));
      (db.tables[table] ??= []).push(...added);
      const result = { data: added[0], error: null };
      return {
        select: () => ({ single: async () => result }),
        then: (resolve: (v: unknown) => unknown) => resolve(result),
      };
    };
    chain["maybeSingle"] = async () => ({ data: rows()[0] ?? null, error: null });
    chain["then"] = (resolve: (v: unknown) => unknown) => resolve({ data: rows(), error: null });
    return chain;
  },
  rpc: async (name: string) => ({ data: name === "is_clinician" ? true : "", error: null }),
}));

vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: client }));
vi.mock("@/lib/provision.server", () => ({ audit: vi.fn() }));
// The shape of the live draft that failed: two patient facts and no examinations.
vi.mock("@/lib/clinical-ai.server", () => ({
  AiError: class extends Error {},
  draftJson: async () => ({
    title: "Synthetic sensitivity case",
    title_ar: "",
    summary: "A fictional patient with cold sensitivity.",
    summary_ar: "",
    objectives: ["Take a pain history"],
    identity: { name: "Test Patient", age: 30, sex: "female", chiefComplaint: "Sensitivity" },
    personality: "Calm.",
    personality_type: "calm",
    facts: Array.from({ length: db.facts }, (_, i) => ({
      id: `f${i}`,
      category: "hpi",
      topic: "Pain",
      answer: `Synthetic answer ${i}.`,
    })),
    diagnosis: "Reversible pulpitis",
    differentials: ["Dentine hypersensitivity"],
    reasoning: "Short pain on cold.",
    treatment_plan: "Remove the cause.",
    referenced_passage_ids: ["p1"],
  }),
}));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children }: { children: React.ReactNode }) => <a href="/">{children}</a>,
}));
vi.mock("@tanstack/react-start", async (original) => ({
  ...(await original<object>()),
  useServerFn: (fn: unknown) => fn,
}));
vi.mock("@/lib/dentbridge.functions", () => ({
  generatePatientPortrait: vi.fn(),
  saveCase: vi.fn(),
  startEncounter: vi.fn(),
  transitionCase: vi.fn(),
}));
vi.mock("@/hooks/use-clinical-auth", () => ({
  useClinicalAuth: () => ({ account: { universityId: "uni", roles: ["super_admin"] } }),
}));

import type { Ctx } from "@/lib/account.server";
import { caseEditor, transitionCase } from "@/lib/casework.server";
import { generateCaseFromMaterial } from "@/lib/materials.server";
import { CaseEditor } from "@/components/doctor/case-editor";

const ctx = { userId: "doctor", supabase: client } as unknown as Ctx;

async function generate(filename: string) {
  db.tables = {
    profiles: [{ id: "doctor", university_id: "uni", status: "active" }],
    course_materials: [{ id: "m1", university_id: "uni", original_filename: filename }],
    source_passages: [{ id: "p1", material_id: "m1", excerpt: "Synthetic text", page_number: 1 }],
  };
  const { id } = await generateCaseFromMaterial(ctx, {
    materialId: "m1",
    specialty: "Endodontics",
    difficulty: "Beginner",
    instructions: "",
  });
  return caseEditor(ctx, id);
}

const show = (editor: Awaited<ReturnType<typeof generate>>) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CaseEditor editor={editor} />
    </QueryClientProvider>,
  );
const exam = { case_id: "draft-1", id: "cold", name: "Cold test", result: "Short response" };
const factsMessage = /Add patient facts in the History tab/;
const examsMessage = /Add at least one examination/;

afterEach(() => {
  cleanup();
  db.facts = 2;
});

describe("a case drafted from course material", () => {
  it("opens in the editor although it is not yet publishable", async () => {
    const editor = await generate("Lecture notes.txt");
    expect(editor.meta.status).toBe("AI Draft");
    expect(editor.payload.facts).toHaveLength(2);
    expect(editor.payload.examinations).toEqual([]);
    expect(casePayloadSchema.safeParse(editor.payload).success).toBe(false);
    show(editor);
    expect(screen.getByRole("alert").textContent).toMatch(factsMessage);
    expect(screen.getByRole("alert").textContent).toMatch(examsMessage);
  });

  it("opens with no examinations and says only that one is needed", async () => {
    db.facts = 5;
    const editor = await generate("Lecture notes.txt");
    expect(editor.payload.examinations).toEqual([]);
    show(editor);
    expect(screen.getByRole("alert").textContent).toMatch(examsMessage);
    expect(screen.getByRole("alert").textContent).not.toMatch(factsMessage);
  });

  it("opens with fewer than five facts and says how many there are", async () => {
    db.facts = 4;
    await generate("Lecture notes.txt");
    db.tables["examinations"] = [exam];
    const editor = await caseEditor(ctx, "draft-1");
    show(editor);
    expect(screen.getByRole("alert").textContent).toContain("4 of at least 5");
    expect(screen.getByRole("alert").textContent).not.toMatch(examsMessage);
  });

  it("changes nothing when opened: material, source links, facts and status survive", async () => {
    await generate("Lecture notes.txt");
    const before = structuredClone(db.tables);
    const editor = await caseEditor(ctx, "draft-1");
    expect(db.tables).toEqual(before);
    expect(editor.meta.status).toBe("AI Draft");
    expect(editor.payload.facts).toHaveLength(2);
    expect(db.tables["source_passages"]).toHaveLength(1);
    expect(db.tables["case_source_references"]).toMatchObject([
      { case_id: "draft-1", passage_id: "p1" },
    ]);
  });

  it("still cannot be approved or published while incomplete", async () => {
    await generate("Lecture notes.txt");
    for (const action of ["approve", "publish"] as const)
      await expect(
        transitionCase(ctx, { id: "draft-1", version: 1, action, note: "" }),
      ).rejects.toThrow("Complete the case");
  });

  it("keeps the topic within the editor's limit for a long filename", async () => {
    const editor = await generate(`${"x".repeat(150)}.txt`);
    expect(editor.payload.topic).toHaveLength(80);
  });
});
