import { beforeEach, describe, expect, it, vi } from "vitest";

const ops = vi.hoisted(() => ({
  profile: {
    id: "s1",
    email: "s1@example.com",
    display_name: "S1",
    status: "active",
    university_id: "uni-a",
  },
  uni: { id: "uni-b", name: "Uni B" },
  updates: [] as { table: string; payload: unknown }[],
  deletes: [] as { table: string }[],
  failTable: null as string | null,
}));

function makeChain(table: string) {
  const chain: Record<string, unknown> = {};
  chain["select"] = () => chain;
  chain["eq"] = () => chain;
  chain["is"] = () => chain;
  chain["maybeSingle"] = async () => ({
    data: table === "profiles" ? ops.profile : table === "universities" ? ops.uni : null,
    error: null,
  });
  chain["update"] = (payload: unknown) => {
    ops.updates.push({ table, payload });
    const res = { error: ops.failTable === table ? new Error("db error") : null };
    const uChain: Record<string, unknown> = {
      eq: () => ({
        is: async () => res,
        then: (resolve: (v: unknown) => unknown) => resolve(res),
      }),
    };
    return uChain;
  };
  chain["delete"] = () => {
    ops.deletes.push({ table });
    const res = { error: ops.failTable === table ? new Error("db error") : null };
    return { eq: async () => res };
  };
  return chain;
}

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: (t: string) => makeChain(t) },
}));
vi.mock("@/lib/account.server", () => ({
  requireSuperAdmin: vi.fn(),
  requireClinician: vi.fn(),
  requireUniversity: vi.fn(),
  isClinician: vi.fn(),
  mediaUrl: vi.fn(),
}));
vi.mock("@/lib/provision.server", () => ({
  audit: vi.fn(),
  grantRole: vi.fn(),
  revokeRole: vi.fn(),
}));
vi.mock("@/lib/invitation-email.server", () => ({ sendInvitationEmail: vi.fn() }));

import { moveUniversity } from "@/lib/admin.server";

beforeEach(() => {
  ops.profile = {
    id: "s1",
    email: "s1@example.com",
    display_name: "S1",
    status: "active",
    university_id: "uni-a",
  };
  ops.uni = { id: "uni-b", name: "Uni B" };
  ops.updates = [];
  ops.deletes = [];
  ops.failTable = null;
});

describe("moveUniversity stale link cleanup (TENANT-01 app-layer defense)", () => {
  it("closes active doctor_students links and deletes group memberships when changing university", async () => {
    await moveUniversity({ userId: "sa", supabase: {} } as never, {
      userId: "s1",
      universityId: "uni-b",
    });

    expect(ops.updates.map((u) => u.table)).toEqual([
      "profiles",
      "doctor_students",
      "doctor_students",
    ]);
    expect(ops.deletes.map((d) => d.table)).toEqual(["clinical_group_members"]);
  });

  it("does not remove links when moving to the same university", async () => {
    ops.uni = { id: "uni-a", name: "Uni A" };
    await moveUniversity({ userId: "sa", supabase: {} } as never, {
      userId: "s1",
      universityId: "uni-a",
    });
    expect(ops.updates.map((u) => u.table)).toEqual(["profiles"]);
    expect(ops.deletes).toEqual([]);
  });

  it("throws if previous university links fail to close", async () => {
    ops.failTable = "clinical_group_members";
    await expect(
      moveUniversity({ userId: "sa", supabase: {} } as never, {
        userId: "s1",
        universityId: "uni-b",
      }),
    ).rejects.toThrow("could not be fully closed");
  });
});
