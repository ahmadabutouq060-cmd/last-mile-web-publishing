import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  register: vi.fn(),
  generate: vi.fn(),
  navigate: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => mocks.navigate }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/dentbridge.functions", () => ({
  getCourseMaterials: mocks.list,
  registerCourseMaterial: mocks.register,
  generateCaseFromMaterial: mocks.generate,
}));

import { CourseMaterialsPanel } from "@/components/doctor/materials-panel";

const show = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <CourseMaterialsPanel />
    </QueryClientProvider>,
  );
const material = {
  id: "m1",
  original_filename: "Lecture.txt",
  passage_count: 2,
  linked_case_count: 0,
  created_at: "2026-12-01T00:00:00Z",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.list.mockResolvedValue([material]);
  mocks.register.mockResolvedValue({ reused: false });
  mocks.generate.mockResolvedValue({ ok: true, id: "case-1", linkedPassages: 2 });
});
afterEach(cleanup);

describe("course materials panel", () => {
  it("registers pasted text", async () => {
    show();
    fireEvent.change(screen.getByLabelText("Document title / filename"), {
      target: { value: "Notes.txt" },
    });
    fireEvent.change(screen.getByLabelText("Extracted course content"), {
      target: { value: "  Pulpitis lecture content for students.  " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save & extract passages" }));
    await waitFor(() => expect(mocks.register).toHaveBeenCalled());
    expect(mocks.register.mock.calls[0]![0]).toMatchObject({
      data: { filename: "Notes.txt", extractedText: "Pulpitis lecture content for students." },
    });
  });

  it("lists materials and opens the generated draft", async () => {
    show();
    fireEvent.click(await screen.findByRole("button", { name: /Generate AI Draft case/ }));
    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith({ to: "/review/$id", params: { id: "case-1" } }),
    );
    expect(mocks.generate.mock.calls[0]![0]).toMatchObject({ data: { materialId: "m1" } });
  });

  it("says when the list cannot be loaded", async () => {
    mocks.list.mockRejectedValue(new Error("down"));
    show();
    expect((await screen.findByRole("alert")).textContent).toContain("Could not load");
  });
});
