import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const i18n = vi.hoisted(() => ({ lang: "en" }));
vi.mock("@/lib/i18n", () => ({
  useI18n: () => ({ tr: (en: string, ar: string) => (i18n.lang === "ar" ? ar : en) }),
}));
// jsdom has no WebGL, which is exactly the failure the page must handle.
vi.mock("@/lib/vr/tooth-scene", () => ({
  createToothScene: () => {
    throw new Error("WebGL unavailable");
  },
}));

import { DentbridgeVr } from "@/components/vr/dentbridge-vr";
import { loadProgress, progressKey, saveProgress } from "@/lib/vr/progress";

const answer = (label: string) => fireEvent.click(screen.getByLabelText(label));
function takeAssessment() {
  fireEvent.click(screen.getByRole("button", { name: "Short assessment" }));
  answer("Enamel");
  answer("In the enamel");
  answer("An anatomical part containing several tissues");
  answer("Healthy tooth tissue and the pulp");
}

beforeEach(() => {
  i18n.lang = "en";
  localStorage.clear();
});
afterEach(cleanup);

describe("DENTBRIDGE VR page", () => {
  it("explains a 3D failure and still offers descriptions and the assessment", async () => {
    render(<DentbridgeVr owner="a" />);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("WebGL"));
    fireEvent.click(screen.getByRole("button", { name: "Select pulp" }));
    expect(screen.getByText(/blood vessels and nerves/)).toBeTruthy();
    expect(screen.queryByText(/headset VR available/i)).toBeNull();
    expect(screen.queryByRole("button", { name: /enter vr/i })).toBeNull();
  });

  it("gives feedback, saves the score in this browser for this user and clears it", () => {
    const view = render(<DentbridgeVr owner="a" />);
    takeAssessment();
    expect(screen.getByText("Score: 3 of 4")).toBeTruthy();
    expect(screen.getByText(/Incorrect\./)).toBeTruthy();
    expect(loadProgress("a").assessment).toMatchObject({ score: 3, total: 4 });
    expect(loadProgress("b").assessment).toBeNull();
    view.unmount();
    render(<DentbridgeVr owner="a" />);
    expect(screen.getByText("Last assessment: 3 of 4.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear saved progress" }));
    expect(localStorage.getItem(progressKey("a"))).toBeNull();
    expect(screen.getByText("Assessment not taken yet.")).toBeTruthy();
  });

  it("speaks Arabic", () => {
    i18n.lang = "ar";
    render(<DentbridgeVr owner="a" />);
    fireEvent.click(screen.getByRole("button", { name: "تمرين إزالة التسوس" }));
    expect(screen.getByText("الخطوة 1: حدّد الآفة")).toBeTruthy();
  });

  it("ignores damaged saved data and reports a browser that refuses to save", () => {
    localStorage.setItem(progressKey("a"), "{broken");
    expect(loadProgress("a").exercise).toBeNull();
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    expect(saveProgress("a", loadProgress("a"))).toBe(false);
    spy.mockRestore();
  });
});
