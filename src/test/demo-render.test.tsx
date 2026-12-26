import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/use-clinical-auth", () => ({
  ClinicalAuthProvider: ({ children }: { children: import("react").ReactNode }) => children,
  useClinicalAuth: () => ({
    user: null,
    loading: false,
    account: null,
    accountLoading: false,
    accountError: null,
    refreshAccount: async () => {},
  }),
}));

import { routeTree } from "@/routeTree.gen";

const makeRouter = () =>
  createRouter({
    routeTree,
    context: { queryClient: new QueryClient() },
    history: createMemoryHistory({ initialEntries: ["/demo"] }),
  });

describe("/demo scripted preview", () => {
  afterEach(() => localStorage.clear());
  it("renders in English and Arabic without network calls", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const router = makeRouter();
    await router.load();
    const { unmount } = render(<RouterProvider router={router} />);
    expect(await screen.findByRole("heading", { name: /Sara, 34.*tooth 25/ })).toBeInTheDocument();
    expect(screen.getByText("Quick interview")).toBeInTheDocument();
    await waitFor(() => expect(fetchSpy).not.toHaveBeenCalled());
    unmount();
    localStorage.setItem("dentbridge-lang", "ar");
    const arabicRouter = makeRouter();
    await arabicRouter.load();
    render(<RouterProvider router={arabicRouter} />);
    expect(
      await screen.findByRole("heading", { name: /سارة، 34 عامًا.*السن 25/ }),
    ).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
