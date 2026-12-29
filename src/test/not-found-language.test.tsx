import { render, screen, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  Link: ({ children }: { children: React.ReactNode }) => <a href="/">{children}</a>,
}));

import { NotFoundComponent } from "@/routes/__root";

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe("404 page language", () => {
  it("follows the saved Arabic preference", async () => {
    window.localStorage.setItem("dentbridge-lang", "ar");
    render(<NotFoundComponent />);
    expect(await screen.findByText("الصفحة غير موجودة")).toBeTruthy();
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("stays English by default", () => {
    render(<NotFoundComponent />);
    expect(screen.getByText("Page not found")).toBeTruthy();
  });
});
