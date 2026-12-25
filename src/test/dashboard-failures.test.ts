import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ failed: "", settingsMissing: false }));
vi.mock("@/lib/account.server", () => ({
  requireSuperAdmin: vi.fn(),
  requireClinician: vi.fn(),
  requireUniversity: vi.fn(),
}));
vi.mock("@/lib/provision.server", () => ({
  audit: vi.fn(),
  grantRole: vi.fn(),
  revokeRole: vi.fn(),
}));
vi.mock("@/lib/invitation-email.server", () => ({ sendInvitationEmail: vi.fn() }));
vi.mock("@/lib/clinical-ai.server", () => ({ AiError: class extends Error {} }));
vi.mock("@/lib/assistant-attachments.server", () => ({ studyInput: vi.fn() }));
const query = (table: string) => {
  const result = () => ({
    data:
      db.failed === table || (table === "platform_settings" && db.settingsMissing)
        ? null
        : table === "platform_settings"
          ? { student_signup_open: false, invitation_expiry_days: 14 }
          : [],
    count: 0,
    error: db.failed === table ? new Error("Database unavailable") : null,
  });
  const chain: Record<string, unknown> = {};
  for (const name of ["select", "eq", "neq", "gte", "gt", "is", "in", "order", "limit"])
    chain[name] = () => chain;
  chain["maybeSingle"] = async () => result();
  chain["then"] = (resolve: (value: unknown) => unknown) => Promise.resolve(result()).then(resolve);
  return chain;
};
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: (table: string) => query(table) },
}));
import { analytics, getSettings, listGroups, listUniversities, overview } from "@/lib/admin.server";
import { myLearning } from "@/lib/doctor.server";
const ctx = { userId: "qa", supabase: { from: query } } as never;
beforeEach(() => {
  db.failed = "";
  db.settingsMissing = false;
});

describe("dashboard failures are not empty successful results", () => {
  it.each(["clinical_group_members", "universities"])(
    "does not show incomplete group data after a failed %s lookup",
    async (table) => {
      db.failed = table;
      await expect(listGroups(ctx)).rejects.toThrow("Could not load the groups");
    },
  );
  it.each(["profiles", "clinical_cases"])(
    "does not report zero university activity after a failed %s lookup",
    async (table) => {
      db.failed = table;
      await expect(listUniversities(ctx)).rejects.toThrow("Could not load the universities");
    },
  );
  it.each([
    "clinical_group_members",
    "assignments",
    "student_feedback",
    "doctor_students",
    "encounters",
  ])("rejects a failed student %s query", async (table) => {
    db.failed = table;
    await expect(myLearning(ctx)).rejects.toThrow("Could not load your learning activity");
  });
  it.each([
    "user_roles",
    "clinical_cases",
    "encounters",
    "role_invitations",
    "profiles",
    "audit_logs",
  ])("rejects a failed overview %s query", async (table) => {
    db.failed = table;
    await expect(overview(ctx)).rejects.toThrow("Could not load the platform overview");
  });
  it.each(["assessment_results", "clinical_cases", "universities", "profiles"])(
    "rejects failed analytics from %s",
    async (table) => {
      db.failed = table;
      await expect(analytics(ctx)).rejects.toThrow("Could not load platform analytics");
    },
  );
  it("does not present open registration defaults for missing settings", async () => {
    db.settingsMissing = true;
    await expect(getSettings(ctx)).rejects.toThrow("Could not load platform settings");
  });
  it("does not present open registration defaults on a settings lookup error", async () => {
    db.failed = "platform_settings";
    await expect(getSettings(ctx)).rejects.toThrow("Could not load platform settings");
  });
  it("keeps a genuinely empty workspace and closed registration usable", async () => {
    await expect(myLearning(ctx)).resolves.toMatchObject({ groups: [], work: [], feedback: [] });
    await expect(overview(ctx)).resolves.toMatchObject({ students: 0, doctors: 0 });
    await expect(analytics(ctx)).resolves.toMatchObject({ assessments: 0 });
    await expect(getSettings(ctx)).resolves.toMatchObject({ student_signup_open: false });
  });
});
