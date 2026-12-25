import { beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ rows: [] as unknown[], writes: vi.fn() }));
const from = () => {
  const chain: Record<string, unknown> = {};
  for (const key of ["select", "eq", "in", "order", "limit"]) chain[key] = () => chain;
  for (const key of ["insert", "update", "upsert", "delete"]) chain[key] = state.writes;
  chain["maybeSingle"] = async () => ({ data: state.rows.shift(), error: null });
  return chain;
};
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: () => from() } }));
vi.mock("@/lib/account.server", () => ({
  requireSuperAdmin: vi.fn(),
  requireClinician: vi.fn(async () => "uni-a"),
  requireUniversity: vi.fn(async () => "uni-a"),
  isClinician: vi.fn(async () => true),
  mediaUrl: vi.fn(),
}));
vi.mock("@/lib/provision.server", () => ({
  audit: vi.fn(),
  grantRole: vi.fn(),
  revokeRole: vi.fn(),
}));
vi.mock("@/lib/invitation-email.server", () => ({ sendInvitationEmail: vi.fn() }));
import { assignStudent, setGroupMember } from "@/lib/admin.server";
import { addFeedback } from "@/lib/doctor.server";
import { encounterView } from "@/lib/encounter.server";
import { rateAssessment } from "@/lib/casework.server";
const ctx = { userId: "doctor-a", supabase: { from } } as never;
beforeEach(() => {
  state.rows.length = 0;
  state.writes.mockClear();
});

describe("application guards against stale cross-university relationships", () => {
  it("does not assign a student from another university", async () => {
    state.rows.push(
      { id: "doctor-a", university_id: "uni-a", status: "active" },
      { id: "student-b", university_id: "uni-b", status: "active" },
    );
    await expect(
      assignStudent(ctx, { doctorId: "doctor-a", studentId: "student-b", note: "QA" }),
    ).rejects.toThrow("same university");
    expect(state.writes).not.toHaveBeenCalled();
  });
  it("does not add a foreign university member to a group", async () => {
    state.rows.push(
      { id: "group-a", name: "QA", university_id: "uni-a" },
      { id: "student-b", university_id: "uni-b", status: "active" },
    );
    await expect(
      setGroupMember(ctx, { groupId: "group-a", userId: "student-b", add: true }),
    ).rejects.toThrow("this university");
    expect(state.writes).not.toHaveBeenCalled();
  });
  it("does not save feedback when broad or stale RLS returns a foreign profile", async () => {
    state.rows.push({ id: "student-b", university_id: "uni-b" });
    await expect(
      addFeedback(ctx, { studentId: "student-b", encounterId: null, body: "QA" }),
    ).rejects.toThrow("not assigned");
    expect(state.writes).not.toHaveBeenCalled();
  });
  it("does not load encounter details through a stale foreign relationship", async () => {
    state.rows.push({ id: "attempt-b", user_id: "student-b", university_id: "uni-b" });
    await expect(encounterView(ctx, "attempt-b")).rejects.toThrow("not available");
    expect(state.rows).toHaveLength(0);
  });
  it("does not write a foreign assessment review", async () => {
    state.rows.push({
      id: "assessment-b",
      encounters: { user_id: "student-b", university_id: "uni-b", is_preview: false },
    });
    await expect(
      rateAssessment(ctx, { assessmentId: "assessment-b", rating: null, note: "QA" }),
    ).rejects.toThrow("your university");
    expect(state.writes).not.toHaveBeenCalled();
  });
});
