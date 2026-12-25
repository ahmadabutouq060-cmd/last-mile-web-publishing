import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  results: [] as { data: unknown; error: unknown }[],
  writes: vi.fn(),
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: () => {
      const chain: Record<string, unknown> = {};
      for (const method of ["select", "eq", "limit", "maybeSingle"]) chain[method] = () => chain;
      chain["insert"] = db.writes;
      chain["then"] = (
        resolve: (value: unknown) => unknown,
        reject: (reason: unknown) => unknown,
      ) => Promise.resolve(db.results.shift()).then(resolve, reject);
      return chain;
    },
  },
}));
import { requestExamination } from "@/lib/encounter.server";

const ctx = { userId: "student-a", supabase: {} } as Parameters<typeof requestExamination>[0];
const encounter = {
  id: "attempt-a",
  user_id: "student-a",
  case_id: "case-a",
  case_version: 1,
  status: "Active",
  mode: "Guided",
};
beforeEach(() => {
  vi.clearAllMocks();
  db.results.length = 0;
  db.results.push(
    { data: encounter, error: null },
    { data: { status: "Published", version: 1 }, error: null },
  );
});
describe("examination request recovery", () => {
  it("keeps a repeated unavailable examination unavailable without writing a duplicate", async () => {
    db.results.push({
      data: [{ id: "action-a", details: { examination: "cold", available: false } }],
      error: null,
    });
    await expect(
      requestExamination(ctx, { id: "attempt-a", examination: "cold" }),
    ).resolves.toEqual({
      available: false,
      repeated: true,
    });
    expect(db.writes).not.toHaveBeenCalled();
  });
  it("surfaces a history load failure before recording another examination", async () => {
    db.results.push({ data: null, error: new Error("simulated read failure") });
    await expect(requestExamination(ctx, { id: "attempt-a", examination: "cold" })).rejects.toThrow(
      "Could not load previous examination requests",
    );
    expect(db.writes).not.toHaveBeenCalled();
  });
  it("does not turn a failed examination lookup into an unavailable clinical result", async () => {
    db.results.push(
      { data: [], error: null },
      { data: null, error: new Error("simulated read failure") },
    );
    await expect(requestExamination(ctx, { id: "attempt-a", examination: "cold" })).rejects.toThrow(
      "Could not load the examination",
    );
    expect(db.writes).not.toHaveBeenCalled();
  });
});
