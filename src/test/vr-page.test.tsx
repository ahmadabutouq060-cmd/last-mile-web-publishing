import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const i18n = vi.hoisted(() => ({ lang: "en" }));
vi.mock("@/lib/i18n", () => ({
  useI18n: () => ({ tr: (en: string, ar: string) => (i18n.lang === "ar" ? ar : en) }),
}));
// jsdom has no WebGL, which is exactly the failure the page must handle. The guided exercise
// test stands a silent view in its place and clicks on it through the handlers.
const view = vi.hoisted(() => ({ works: false, handlers: null as SceneHandlers | null }));
vi.mock("@/lib/vr/tooth-scene", () => ({
  createToothScene: (_: HTMLElement, handlers: SceneHandlers) => {
    if (!view.works) throw new Error("WebGL unavailable");
    view.handlers = handlers;
    return {
      update() {},
      preset() {},
      resetView() {},
      rotate() {},
      zoom() {},
      dispose() {},
      setHandMode() {},
    };
  },
}));

// The full mouth is covered by its own tests; here it only has to stay out of the way.
vi.mock("@/components/vr/mouth/mouth-lab", () => ({ MouthLab: () => null }));

import { DentbridgeVr } from "@/components/vr/dentbridge-vr";
import { loadProgress, progressKey, saveProgress } from "@/lib/vr/progress";
import { LESION } from "@/lib/vr/tooth-math";
import type { SceneHandlers } from "@/lib/vr/tooth-scene";

/** The page opens on the full mouth; these tests are about the molar activities. */
function openMolar() {
  fireEvent.click(screen.getByRole("button", { name: "Explore the molar" }));
}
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
  view.works = false;
  view.handlers = null;
  localStorage.clear();
});
afterEach(cleanup);

describe("DENTBRIDGE VR page", () => {
  it("explains a 3D failure and still offers descriptions and the assessment", async () => {
    render(<DentbridgeVr owner="a" />);
    openMolar();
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
    expect(screen.getByRole("button", { name: "فحصت السن" })).toBeTruthy();
  });

  it("guides the exercise from inspection to a measured review, and resets", async () => {
    view.works = true;
    render(<DentbridgeVr owner="a" />);
    await waitFor(() => expect(view.handlers).not.toBeNull());
    const click = (x: number, z: number) => {
      act(() => view.handlers!.onPick("enamel", x, z, true));
    };
    const press = (x: number, z: number) => {
      act(() => void view.handlers!.onToolStart(x, z));
    };
    const exercise = () => screen.getByRole("region", { name: "Caries exercise" });
    const says = () => exercise().querySelector('[role="status"]')!.textContent;
    fireEvent.click(screen.getByRole("button", { name: "Caries exercise" }));
    expect(screen.queryByLabelText(/Round bur/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "I have inspected the tooth" }));
    click(-0.8, -0.8);
    expect(says()).toContain("healthy");
    click(LESION.x, LESION.z);
    expect(says()).toContain("Correct");
    fireEvent.click(screen.getByLabelText(/Spoon excavator/));
    expect(says()).toContain("Choose the round bur");
    expect(screen.queryByRole("progressbar")).toBeNull();
    fireEvent.click(screen.getByLabelText(/Round bur/));
    click(-0.8, -0.8);
    for (let n = 0; n < 12; n++)
      for (let x = -0.48; x <= 0.5; x += 0.16)
        for (let z = -0.48; z <= 0.5; z += 0.16) press(LESION.x + x, LESION.z + z);
    expect(screen.getByText("Measured in this attempt")).toBeTruthy();
    expect(screen.getByRole("progressbar").getAttribute("value")).toBe("100");
    const result = (name: string) => screen.getByText(name).nextSibling!.textContent;
    expect(result("Wrong spots chosen as the lesion")).toBe("1");
    expect(result("Presses on healthy tissue")).toBe("1");
    expect(loadProgress("a").exercise).toMatchObject({ times: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Reset and try again" }));
    expect(screen.queryByText("Measured in this attempt")).toBeNull();
    expect(screen.getByRole("button", { name: "I have inspected the tooth" })).toBeTruthy();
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
