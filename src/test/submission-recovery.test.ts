import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_RUBRIC, emptySubmission, reportSchema } from "@/lib/clinical";
const db = vi.hoisted(() => ({
  queue: [] as { data: unknown; error: unknown }[],
  calls: [] as { table: string; operations: { name: string; args: unknown[] }[] }[],
  judge: vi.fn(),
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from(table: string) {
      const call = { table, operations: [] as { name: string; args: unknown[] }[] };
      db.calls.push(call);
      const take = () => {
        const result = db.queue.shift();
        if (!result) throw new Error("Unexpected DB operation: " + table);
        return result;
      };
      const chain: Record<string, unknown> = {};
      for (const name of ["select", "eq", "is", "update", "insert", "upsert", "order", "limit"])
        chain[name] = (...args: unknown[]) => {
          call.operations.push({ name, args });
          return chain;
        };
      chain["maybeSingle"] = async () => take();
      chain["then"] = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
        Promise.resolve().then(take).then(resolve, reject);
      return chain;
    },
  },
}));
vi.mock("@/lib/clinical-ai.server", () => ({
  AiError: class extends Error {},
  judgeChecklists: db.judge,
  patientTurn: vi.fn(),
  guideHint: vi.fn(),
  speak: vi.fn(),
  transcribe: vi.fn(),
}));
import { saveDraft, submitEncounter } from "@/lib/encounter.server";
import type { Ctx } from "@/lib/account.server";
const ctx = { userId: "student-a" } as Ctx;
const encounter = {
  id: "attempt-a",
  user_id: "student-a",
  case_id: "case-a",
  case_version: 1,
  status: "Reasoning",
  is_preview: false,
  completed_at: null,
};
const ok = (data: unknown) => ({ data, error: null });
const fail = () => ({ data: null, error: { message: "Simulated write failure" } });
const rubric = DEFAULT_RUBRIC.map((r) => ({
  ...r,
  items: ["history", "examination"].includes(r.key)
    ? []
    : [{ id: r.key, text: "An authored observable criterion." }],
}));
const answer = Object.fromEntries(
  Object.keys(emptySubmission).map((key) => [
    key,
    "A sufficiently detailed fictional student answer.",
  ]),
) as typeof emptySubmission;

function queueAssessment() {
  db.judge.mockResolvedValue({
    summary: "Fictional assessment",
    strengths: [],
    weaknesses: [],
    incorrect: [],
    recommendations: [],
    categories: rubric
      .filter((r) => r.items.length)
      .map((r) => ({
        key: r.key,
        explanation: "",
        advice: "",
        items: [{ id: r.key, verdict: "not_met", evidence: "" }],
      })),
  });
  db.queue.push(
    ok(encounter),
    ok(null),
    ok({ status: "Published", version: 1 }),
    ok({ rubric }),
    ok({ data: answer, submitted_at: "2026-12-25T00:00:00Z" }),
    ok({
      identity: { name: "Fictional Patient", age: 25, chiefComplaint: "A fictional complaint." },
      facts: [{ id: "fact-a", topic: "History", answer: "Authored fact." }],
    }),
    ok({
      rubric,
      diagnosis: "Authored answer",
      pulpal_diagnosis: "",
      apical_diagnosis: "",
      interpretation: "",
      reasoning: "",
      radiographic_interpretation: "",
      treatment_plan: "",
      follow_up: "",
      patient_education: "",
    }),
    ok({ summary: "", learning_objectives: [] }),
    ok([]),
    ok([]),
    ok([]),
    ok({ status: "Published", version: 1 }),
  );
}
beforeEach(() => {
  db.queue.length = 0;
  db.calls.length = 0;
  vi.clearAllMocks();
});
describe("Recovering final submissions", () => {
  it("does not mark an unscored saved assessment completed or call AI again", async () => {
    db.queue.push(ok(encounter), ok({ score: null }));
    await expect(submitEncounter(ctx, { id: "attempt-a", data: emptySubmission })).rejects.toThrow(
      "has no score",
    );
    expect(db.judge).not.toHaveBeenCalled();
    expect(db.calls.some((c) => c.operations.some((o) => o.name === "update"))).toBe(false);
  });
  it("persists a schema-valid report for the locked final answer before completing the attempt", async () => {
    queueAssessment();
    db.queue.push(ok(null), ok(null));
    await expect(submitEncounter(ctx, { id: "attempt-a", data: emptySubmission })).resolves.toEqual(
      { total: 0 },
    );
    const stored = db.calls.find(
      (call) =>
        call.table === "assessment_results" && call.operations.some((op) => op.name === "insert"),
    );
    const payload = stored?.operations.find((op) => op.name === "insert")?.args[0] as Record<
      string,
      unknown
    >;
    expect(payload["submission"]).toEqual(answer);
    expect(reportSchema.safeParse(payload["report"]).success).toBe(true);
    expect(payload["status"]).toBe("Pending Doctor Review");
    expect(db.queue).toHaveLength(0);
  });
  it("preserves the final answer and reports a failed report write without completing the attempt", async () => {
    queueAssessment();
    db.queue.push(fail(), ok(null));
    await expect(submitEncounter(ctx, { id: "attempt-a", data: emptySubmission })).rejects.toThrow(
      "report could not be stored",
    );
    expect(
      db.calls.some(
        (call) => call.table === "encounters" && call.operations.some((op) => op.name === "update"),
      ),
    ).toBe(false);
    expect(db.queue).toHaveLength(0);
  });
  it("recovers the first stored report if another request won the report insert", async () => {
    queueAssessment();
    db.queue.push(fail(), ok({ score: 64 }), ok(null));
    await expect(submitEncounter(ctx, { id: "attempt-a", data: emptySubmission })).resolves.toEqual(
      { total: 64 },
    );
    expect(db.queue).toHaveLength(0);
  });
  it("surfaces a completion update failure after the report has been stored", async () => {
    queueAssessment();
    db.queue.push(ok(null), fail());
    await expect(submitEncounter(ctx, { id: "attempt-a", data: emptySubmission })).rejects.toThrow(
      "report is saved",
    );
    expect(db.queue).toHaveLength(0);
  });
  it("returns an existing report without making another AI call and repairs completion status", async () => {
    db.queue.push(ok(encounter), ok({ score: 84.7 }), ok(null));
    expect(await submitEncounter(ctx, { id: "attempt-a", data: emptySubmission })).toEqual({
      total: 84.7,
    });
    expect(db.judge).not.toHaveBeenCalled();
    expect(db.calls.some((c) => c.table === "encounter_submissions")).toBe(false);
    expect(db.calls.at(-1)?.operations.find((o) => o.name === "update")?.args[0]).toMatchObject({
      status: "Completed",
    });
  });
  it("rejects a missing checklist before saving or locking the final answer", async () => {
    db.queue.push(
      ok(encounter),
      ok(null),
      ok({ status: "Published", version: 1 }),
      ok({ rubric: DEFAULT_RUBRIC }),
    );
    await expect(submitEncounter(ctx, { id: "attempt-a", data: emptySubmission })).rejects.toThrow(
      "complete the rubric",
    );
    expect(db.calls.some((c) => c.table === "encounter_submissions")).toBe(false);
    expect(db.judge).not.toHaveBeenCalled();
  });
  it("does not grade a case using a different version's current answer key", async () => {
    db.queue.push(ok(encounter), ok(null), ok({ status: "Published", version: 2 }));
    await expect(submitEncounter(ctx, { id: "attempt-a", data: emptySubmission })).rejects.toThrow(
      "changed",
    );
    expect(db.calls.some((c) => c.table === "encounter_submissions")).toBe(false);
  });
  it("prevents a late autosave from overwriting an already submitted answer", async () => {
    db.queue.push(ok(encounter), ok({ submitted_at: null }), ok(null));
    await expect(saveDraft(ctx, { id: "attempt-a", data: emptySubmission })).rejects.toThrow(
      "already be submitted",
    );
    expect(db.calls.at(-1)?.operations).toContainEqual({
      name: "is",
      args: ["submitted_at", null],
    });
  });
});
