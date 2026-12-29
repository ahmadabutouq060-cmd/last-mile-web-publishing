import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { Suspense, type ComponentType, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  group: {} as Record<string, unknown>,
  profile: {} as Record<string, unknown>,
  writes: [] as string[],
  board: {} as unknown,
  groups: {} as unknown,
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from(table: string) {
      const chain: Record<string, unknown> = {};
      for (const name of ["select", "eq", "in"]) chain[name] = () => chain;
      chain["maybeSingle"] = async () => ({
        data: table === "profiles" ? db.profile : db.group,
        error: null,
      });
      chain["then"] = (resolve: (v: unknown) => unknown) => resolve({ count: 1, error: null });
      chain["upsert"] = async () => {
        db.writes.push("add");
        return { error: null };
      };
      chain["delete"] = () => {
        db.writes.push("remove");
        return chain;
      };
      return chain;
    },
  },
}));
vi.mock("@/lib/account.server", () => ({ requireSuperAdmin: vi.fn() }));
vi.mock("@/lib/provision.server", () => ({ audit: vi.fn() }));
vi.mock("@/lib/invitation-email.server", () => ({ sendInvitationEmail: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options }),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/dentbridge.functions", () => ({
  getAssignmentBoard: async () => db.board,
  listGroups: async () => db.groups,
  saveGroup: vi.fn(),
  setGroupMember: vi.fn(),
}));
vi.mock("@/components/role-ui", () => ({
  RolePage: ({ children }: { children: ReactNode }) => <>{children}</>,
  Section: ({ title, children }: { title: string; children: ReactNode }) => (
    <section aria-label={title}>{children}</section>
  ),
  privateHead: () => () => ({}),
  useAct: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/components/clinical-shell", () => ({
  PageHeading: () => null,
  EmptyState: () => null,
}));
vi.mock("@/components/pick", () => ({
  Pick: ({ label, options }: { label: string; options: { id: string; name: string }[] }) => (
    <ul aria-label={label}>
      {options.map((o) => (
        <li key={o.id}>{o.name}</li>
      ))}
    </ul>
  ),
}));

import type { Ctx } from "@/lib/account.server";
import { setGroupMember } from "@/lib/admin.server";
import { Route } from "@/routes/admin.groups";

const ctx = { userId: "super" } as Ctx;
const change = (add: boolean) => setGroupMember(ctx, { groupId: "g", userId: "u", add });

beforeEach(() => {
  db.group = { id: "g", name: "Group A", university_id: "uni-a", archived_at: null };
  db.profile = { id: "u", email: "u@example.test", status: "active", university_id: "uni-a" };
  db.writes = [];
});
afterEach(cleanup);

describe("adding a group member", () => {
  it("allows an active person from the group's university", async () => {
    await expect(change(true)).resolves.toEqual({ saved: true });
    expect(db.writes).toEqual(["add"]);
  });

  it.each([
    ["another university", { university_id: "uni-b" }, {}, "different university"],
    ["no university", { university_id: null }, {}, "different university"],
    ["a suspended account", { status: "suspended" }, {}, "active accounts"],
    ["an archived group", {}, { archived_at: "2026-12-01" }, "archived"],
  ])("refuses %s without writing", async (_label, profile, group, message) => {
    Object.assign(db.profile, profile);
    Object.assign(db.group, group);
    await expect(change(true)).rejects.toThrow(message);
    expect(db.writes).toEqual([]);
  });

  it("still removes a stale membership", async () => {
    Object.assign(db.profile, { university_id: "uni-b", status: "suspended" });
    db.group["archived_at"] = "2026-12-01";
    await expect(change(false)).resolves.toEqual({ saved: true });
    expect(db.writes).toEqual(["remove"]);
  });
});

describe("group member picker", () => {
  it("offers only active people from the group's university", async () => {
    const person = (name: string, universityId: string, suspended = false) => ({
      id: name,
      name,
      email: "",
      suspended,
      universityId,
    });
    db.board = {
      doctors: [person("Doctor A", "uni-a"), person("Doctor B", "uni-b")],
      students: [person("Student A", "uni-a"), person("Suspended A", "uni-a", true)],
      links: [],
    };
    db.groups = {
      universities: [{ id: "uni-a", name: "A" }],
      groups: [
        {
          id: "g",
          name: "Group A",
          description: "",
          university_id: "uni-a",
          archived_at: null,
          university: "A",
          members: [{ userId: "Stale B", role: "student", name: "Stale B" }],
        },
      ],
    };
    const Page = Route.options.component as ComponentType;
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Suspense>
          <Page />
        </Suspense>
      </QueryClientProvider>,
    );
    const list = await screen.findByRole("list", { name: "Add a doctor or student" });
    expect(list.textContent).toBe("Doctor A · DoctorStudent A · Student");
    // The wrong membership stays visible with its remove button.
    expect(screen.getByRole("button", { name: "Remove Stale B" })).toBeTruthy();
  });
});
