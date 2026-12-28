import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  queue: [] as { table: string; data: unknown; error: unknown }[],
  calls: [] as { table: string; operations: { name: string; args: unknown[] }[] }[],
  sendInvite: vi.fn(),
  authUser: null as null | { id: string; email: string; email_confirmed_at: string | null },
}));

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    auth: {
      admin: {
        getUserById: async () => ({ data: { user: db.authUser }, error: null }),
      },
    },
    rpc(name: string) {
      const table = name === "valid_role_invitations" ? "role_invitations" : name;
      db.calls.push({ table, operations: [{ name: "rpc", args: [name] }] });
      const idx = db.queue.findIndex((q) => q.table === table);
      if (idx === -1) throw new Error("Unexpected RPC: " + name);
      const [item] = db.queue.splice(idx, 1);
      return Promise.resolve({ data: item!.data, error: item!.error });
    },
    from(table: string) {
      const call = { table, operations: [] as { name: string; args: unknown[] }[] };
      db.calls.push(call);
      const take = () => {
        const idx = db.queue.findIndex((q) => q.table === table);
        if (idx === -1) throw new Error("Unexpected DB operation: " + table);
        const [item] = db.queue.splice(idx, 1);
        return { data: item!.data, error: item!.error };
      };
      const chain: Record<string, unknown> = {};
      for (const name of [
        "select",
        "eq",
        "is",
        "gt",
        "in",
        "order",
        "limit",
        "update",
        "insert",
        "upsert",
        "delete",
      ])
        chain[name] = (...args: unknown[]) => {
          call.operations.push({ name, args });
          return chain;
        };
      chain["maybeSingle"] = async () => take();
      chain["single"] = async () => take();
      chain["then"] = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
        Promise.resolve().then(take).then(resolve, reject);
      return chain;
    },
  },
}));

vi.mock("@/lib/invitation-email.server", () => ({
  sendInvitationEmail: db.sendInvite,
}));

import { inviteMember, joinUniversity, loadAccount, type Ctx } from "@/lib/account.server";
import { provisionAccount } from "@/lib/provision.server";

const row = (table: string, data: unknown, error: unknown = null) => ({ table, data, error });

function makeCtx(opts: { userId?: string; email?: string; isAdmin?: boolean } = {}): Ctx {
  const userId = opts.userId ?? "user-1";
  const email = opts.email ?? "student@example.edu";
  return {
    userId,
    supabase: {
      auth: {
        getUser: async () => ({
          data: {
            user: {
              id: userId,
              email,
              email_confirmed_at: "2026-12-22T00:00:00Z",
              user_metadata: { name: "Test User" },
            },
          },
          error: null,
        }),
      },
      rpc: async (fn: string) => ({
        data: fn === "has_role" ? Boolean(opts.isAdmin) : false,
        error: null,
      }),
    },
  } as unknown as Ctx;
}

beforeEach(() => {
  db.queue.length = 0;
  db.calls.length = 0;
  db.authUser = null;
  delete process.env["INITIAL_SUPER_ADMIN_EMAIL"];
  vi.clearAllMocks();
});

describe("provisionAccount fail-closed behavior", () => {
  it("never grants a role outside atomic invitation acceptance", async () => {
    db.queue.push(
      row("profiles", { id: "u", email: "u@example.edu", status: "active", university_id: null }),
      row("role_invitations", [{ id: "invite", role: "doctor", university_id: "uni" }]),
      row("accept_role_invitation", false),
    );
    expect(await provisionAccount({ id: "u", email: "u@example.edu" }, { signIn: false })).toBe(
      "active",
    );
    expect(db.calls.some((c) => c.table === "user_roles")).toBe(false);
    expect(db.calls.filter((c) => c.table === "profiles")).toHaveLength(1);
  });
  it("closes registration when platform_settings returns null", async () => {
    db.queue.push(
      row("profiles", null),
      row("role_invitations", []),
      row("platform_settings", null),
    );
    expect(
      await provisionAccount(
        { id: "u-new", email: "new@example.edu", name: "New" },
        { signIn: true },
      ),
    ).toBe("closed");
  });

  it("closes registration when platform_settings query errors", async () => {
    db.queue.push(
      row("profiles", null),
      row("role_invitations", []),
      row("platform_settings", null, { message: "boom" }),
    );
    expect(
      await provisionAccount(
        { id: "u-new", email: "new@example.edu", name: "New" },
        { signIn: true },
      ),
    ).toBe("closed");
  });

  it("closes registration when student_signup_open is false", async () => {
    db.queue.push(
      row("profiles", null),
      row("role_invitations", []),
      row("platform_settings", { student_signup_open: false }),
    );
    expect(
      await provisionAccount(
        { id: "u-new", email: "new@example.edu", name: "New" },
        { signIn: true },
      ),
    ).toBe("closed");
  });

  it("bootstraps only the configured, email-verified owner when there is no prior Super Admin", async () => {
    process.env["INITIAL_SUPER_ADMIN_EMAIL"] = "202412006@students.asu.edu.jo";
    db.authUser = {
      id: "owner-user",
      email: "202412006@students.asu.edu.jo",
      email_confirmed_at: "2026-12-27T00:00:00Z",
    };
    db.queue.push(
      row("profiles", null),
      row("role_invitations", []),
      row("user_roles", null),
      row("role_history", null),
      row("profiles", null),
      row("profiles", {
        id: "owner-user",
        email: "202412006@students.asu.edu.jo",
        status: "active",
        university_id: null,
      }),
      row("user_roles", [{ id: "role-1" }]),
      row("user_roles", []),
      row("role_history", null),
      row("audit_logs", null),
      row("profiles", null),
    );

    expect(
      await provisionAccount(
        { id: "owner-user", email: "202412006@students.asu.edu.jo" },
        { signIn: true },
      ),
    ).toBe("active");
    const grant = db.calls.find(
      (call) =>
        call.table === "user_roles" &&
        call.operations.some((operation) => operation.name === "upsert"),
    );
    expect(grant?.table).toBe("user_roles");
    expect(grant?.operations.find((operation) => operation.name === "upsert")?.args[0]).toEqual({
      user_id: "owner-user",
      role: "super_admin",
    });
    expect(db.calls.some((call) => call.table === "platform_settings")).toBe(false);
    expect(db.calls.some((call) => call.table === "audit_logs")).toBe(true);
  });

  it("does not bootstrap an unverified owner email", async () => {
    process.env["INITIAL_SUPER_ADMIN_EMAIL"] = "202412006@students.asu.edu.jo";
    db.authUser = {
      id: "owner-user",
      email: "202412006@students.asu.edu.jo",
      email_confirmed_at: null,
    };
    db.queue.push(
      row("profiles", null),
      row("role_invitations", []),
      row("platform_settings", null),
    );

    expect(
      await provisionAccount(
        { id: "owner-user", email: "202412006@students.asu.edu.jo" },
        { signIn: true },
      ),
    ).toBe("closed");
    expect(db.calls.some((call) => call.table === "user_roles")).toBe(false);
  });
});

describe("account.server hardening", () => {
  const activeProfile = {
    id: "user-1",
    email: "student@example.edu",
    status: "active",
    university_id: "uni-1",
  };

  it("throws in loadAccount when user_roles query errors", async () => {
    db.queue.push(
      row("profiles", activeProfile),
      row("role_invitations", []),
      row("profiles", activeProfile),
      row("user_roles", null, { message: "roles unavailable" }),
      row("universities", { id: "uni-1", name: "Test U" }),
      row("doctor_settings", null),
    );
    await expect(loadAccount(makeCtx())).rejects.toThrow("Could not load your account details");
  });

  it("throws in loadAccount when universities query errors", async () => {
    db.queue.push(
      row("profiles", activeProfile),
      row("role_invitations", []),
      row("profiles", activeProfile),
      row("user_roles", [{ role: "student" }]),
      row("universities", null, { message: "uni unavailable" }),
      row("doctor_settings", null),
    );
    await expect(loadAccount(makeCtx())).rejects.toThrow("Could not load your account details");
  });

  it("throws in loadAccount when doctor_settings query errors", async () => {
    db.queue.push(
      row("profiles", activeProfile),
      row("role_invitations", []),
      row("profiles", activeProfile),
      row("user_roles", [{ role: "doctor" }]),
      row("universities", { id: "uni-1", name: "Test U" }),
      row("doctor_settings", null, { message: "settings unavailable" }),
    );
    await expect(loadAccount(makeCtx())).rejects.toThrow("Could not load your account details");
  });

  it("does not disclose another university in inviteMember", async () => {
    db.queue.push(
      row("profiles", { university_id: "uni-1", status: "active" }),
      row("profiles", { id: "other-user", university_id: "uni-2" }),
    );
    await expect(
      inviteMember(makeCtx({ isAdmin: true }), "other@other.edu", "doctor"),
    ).rejects.toThrow("That email cannot be invited to this university.");
    expect(db.sendInvite).not.toHaveBeenCalled();
  });

  it("records an audit entry when a user joins a university", async () => {
    db.queue.push(
      row("universities", { id: "uni-1", name: "Test U" }),
      row("profiles", { university_id: null }),
      row("profiles", null),
      row("audit_logs", null),
    );
    const joined = await joinUniversity(makeCtx(), "ab12cd34");
    expect(joined).toEqual({ id: "uni-1", name: "Test U" });
    const auditCall = db.calls.find((c) => c.table === "audit_logs");
    expect(auditCall).toBeDefined();
    expect(auditCall?.operations.find((o) => o.name === "insert")?.args[0]).toMatchObject({
      actor_id: "user-1",
      action: "university.joined",
      target_type: "university",
      target_id: "uni-1",
      target_label: "Test U",
    });
  });

  it("surfaces backend lookup errors instead of masking them as an unrecognised code", async () => {
    db.queue.push(row("universities", null, { code: "PGRST301", message: "JWT expired" }));
    await expect(joinUniversity(makeCtx(), "AB12CD34")).rejects.toThrow(
      "Unable to verify the university code right now.",
    );
  });

  it("resolves the ASU code without relaxing validation for other short codes", async () => {
    db.queue.push(
      row("universities", { id: "uni-1", name: "Applied Science Private University" }),
      row("profiles", { university_id: "uni-1" }),
    );
    await expect(joinUniversity(makeCtx(), " asu ")).resolves.toMatchObject({ id: "uni-1" });
    expect(db.calls[0]?.operations).toContainEqual({ name: "eq", args: ["join_code", "ASU"] });
  });

  it("rejects the legacy four-digit demo code before querying universities", async () => {
    await expect(joinUniversity(makeCtx(), "1111")).rejects.toThrow(
      "That university code was not recognised.",
    );
    expect(db.calls).toHaveLength(0);
  });

  it("rejects wildcard/malformed codes without querying the database", async () => {
    await expect(joinUniversity(makeCtx(), "%%%%")).rejects.toThrow(
      "That university code was not recognised.",
    );
    await expect(joinUniversity(makeCtx(), "11 1")).rejects.toThrow(
      "That university code was not recognised.",
    );
    expect(db.calls).toHaveLength(0);
  });

  it("does not duplicate enrollment or audit when already a member of the same university", async () => {
    db.queue.push(
      row("universities", { id: "uni-1", name: "Test U" }),
      row("profiles", { university_id: "uni-1" }),
    );
    const joined = await joinUniversity(makeCtx(), " ab12 cd34 ");
    expect(joined).toEqual({ id: "uni-1", name: "Test U" });
    expect(db.calls.find((c) => c.table === "audit_logs")).toBeUndefined();
  });

  it("prevents joining a second university when already enrolled in another", async () => {
    db.queue.push(
      row("universities", { id: "uni-2", name: "Other U" }),
      row("profiles", { university_id: "uni-1" }),
    );
    await expect(joinUniversity(makeCtx(), "CD34EF56")).rejects.toThrow(
      "Your account already belongs to a university.",
    );
  });

  it("surfaces profile lookup errors instead of proceeding with membership update", async () => {
    db.queue.push(
      row("universities", { id: "uni-1", name: "Test U" }),
      row("profiles", null, { code: "57014", message: "timeout" }),
    );
    await expect(joinUniversity(makeCtx(), "AB12CD34")).rejects.toThrow(
      "Could not verify your account membership.",
    );
  });
});
