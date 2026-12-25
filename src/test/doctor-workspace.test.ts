import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  failedTable: "",
  requireClinician: vi.fn(async () => "university-a"),
  from: vi.fn(),
}));

vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mocks.from } }));
vi.mock("@/lib/account.server", () => ({
  requireClinician: mocks.requireClinician,
  requireUniversity: vi.fn(),
}));
vi.mock("@/lib/provision.server", () => ({ audit: vi.fn() }));
vi.mock("@/lib/clinical-ai.server", () => ({ AiError: class extends Error {} }));
vi.mock("@/lib/assistant-attachments.server", () => ({ studyInput: vi.fn() }));

import { myStudents } from "@/lib/doctor.server";

function resultFor(table: string) {
  if (table === "profiles")
    return {
      data: [
        {
          id: "student-a",
          display_name: "Student A",
          email: "a@example.test",
          university_id: "university-a",
        },
      ],
    };
  if (table === "user_roles") return { data: [{ user_id: "student-a" }] };
  if (table === "doctor_students")
    return mocks.failedTable === table
      ? { data: null, error: new Error("assignment query failed") }
      : { data: [{ student_id: "student-a" }] };
  if (table === "assessment_results")
    return mocks.failedTable === table
      ? { data: null, error: new Error("assessment query failed") }
      : { data: [] };
  return { data: [] };
}

function makeQuery(table: string) {
  const query = {} as Record<string, (...args: unknown[]) => unknown>;
  for (const method of ["select", "neq", "order", "eq", "is"]) {
    query[method] = () => query;
  }
  query["limit"] = () => Promise.resolve(resultFor(table));
  query["in"] = () => Promise.resolve(resultFor(table));
  return query;
}

describe("doctor workspace data integrity", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.failedTable = "";
    mocks.from.mockImplementation((table: string) => makeQuery(table));
  });

  it("reports assignment query failures instead of showing students as unassigned", async () => {
    mocks.failedTable = "doctor_students";
    await expect(
      myStudents({ userId: "doctor-a", supabase: { from: mocks.from } } as never),
    ).rejects.toThrow("Could not load your student assignments.");
  });

  it("reports assessment query failures instead of showing zero student activity", async () => {
    mocks.failedTable = "assessment_results";
    await expect(
      myStudents({ userId: "doctor-a", supabase: { from: mocks.from } } as never),
    ).rejects.toThrow("Could not load student assessment activity.");
  });
});
