import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mocks.from } }));

import { reviewNotesFor } from "@/lib/casework.server";
import { insertPassages, readPassages } from "@/lib/materials.server";

function adminCase(filters: [string, string][]) {
  const query = {
    select: () => query,
    eq: (column: string, value: string) => (filters.push([column, value]), query),
    maybeSingle: () => Promise.resolve({ data: { review_comments: "Fix tooth" }, error: null }),
  };
  return query;
}
const rpcContext = (result: unknown) =>
  ({ userId: "doctor", supabase: { rpc: () => Promise.resolve(result) } }) as never;

describe("review notes on a project without the private-notes function", () => {
  beforeEach(() => vi.clearAllMocks());

  it("reads the notes scoped to the clinician's university", async () => {
    const filters: [string, string][] = [];
    mocks.from.mockReturnValue(adminCase(filters));
    const result = await reviewNotesFor(
      rpcContext({ data: null, error: { code: "PGRST202" } }),
      "case-1",
      "uni-a",
    );
    expect(result).toEqual({ data: "Fix tooth", error: null });
    expect(filters).toEqual([
      ["id", "case-1"],
      ["university_id", "uni-a"],
    ]);
  });

  it("never uses the privileged read for any other failure", async () => {
    const error = { code: "42501" };
    const result = await reviewNotesFor(rpcContext({ data: null, error }), "case-1", "uni-a");
    expect(result.error).toBe(error);
    expect(mocks.from).not.toHaveBeenCalled();
  });
});

describe("source passages on a project without page_number", () => {
  beforeEach(() => vi.clearAllMocks());
  const chunks = [{ excerpt: "A", checksum: "a", page_number: 2 }];

  it("stores a sortable page_or_slide instead", async () => {
    const insert = vi
      .fn()
      .mockResolvedValueOnce({ error: { code: "PGRST204" } })
      .mockResolvedValueOnce({ error: null });
    mocks.from.mockReturnValue({ insert });
    expect(await insertPassages("material", chunks)).toBeNull();
    expect(insert.mock.calls[1]![0]).toEqual([
      { material_id: "material", excerpt: "A", checksum: "a", page_or_slide: "0002" },
    ]);
  });

  it("orders by page_or_slide when reading", async () => {
    const ordered: string[] = [];
    const from = () => {
      let column = "";
      const query = {
        select: () => query,
        eq: () => query,
        order: (name: string) => ((column = name), ordered.push(name), query),
        limit: () =>
          Promise.resolve(
            column === "page_number"
              ? { data: null, error: { code: "42703" } }
              : { data: [{ id: "p" }], error: null },
          ),
      };
      return query;
    };
    const result = await readPassages({ userId: "d", supabase: { from } } as never, "material");
    expect(result.data).toEqual([{ id: "p" }]);
    expect(ordered).toEqual(["page_number", "page_or_slide"]);
  });
});
