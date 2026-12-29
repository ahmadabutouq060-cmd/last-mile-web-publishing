import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MouthHandlers } from "@/lib/mouth/scene";
import type { Sight } from "@/lib/mouth/mirror";

const i18n = vi.hoisted(() => ({ lang: "en" }));
vi.mock("@/lib/i18n", () => ({
  useI18n: () => ({ tr: (en: string, ar: string) => (i18n.lang === "ar" ? ar : en) }),
}));
// The geometry and reflection are tested for real in mouth-model.test.ts. Here a stand-in view
// reports what it was told to, so that the screens' own rules can be checked.
const view = vi.hoisted(() => ({
  works: true,
  sight: "seen" as Sight,
  handlers: null as MouthHandlers | null,
}));
vi.mock("@/lib/mouth/scene", () => ({
  createMouthScene: (_: HTMLElement, handlers: MouthHandlers) => {
    if (!view.works) throw new Error("WebGL unavailable");
    view.handlers = handlers;
    const pose = { position: [0, 0, 0], yaw: 0, pitch: 0 };
    return {
      update() {},
      preset() {},
      focus() {},
      look() {},
      rotate() {},
      zoom() {},
      dispose() {},
      setCaption() {},
      inspect() {},
      setCopyDrag() {},
      turnCopy() {},
      sight: () => view.sight,
      mirrorBeside: () => pose,
      nudged: () => pose,
      practice: () => ({ finding: { surface: "lingual" }, eye: {}, target: {}, start: pose }),
    };
  },
}));

import { MouthLab } from "@/components/vr/mouth/mouth-lab";
import { SkillMap } from "@/components/vr/mouth/skill-map";
import {
  EMPTY_SKILLS,
  loadSkills,
  recordAttempt,
  recordCompletion,
  saveSkills,
  skillsKey,
} from "@/lib/mouth/progress";

const noop = () => {};
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const message = () => screen.getByTestId("mouth-message").textContent;
const lab = (practising: boolean, onAttempt = vi.fn(), onComplete = vi.fn()) => (
  <MouthLab practising={practising} onCaries={noop} onAttempt={onAttempt} onComplete={onComplete} />
);
const ready = () => waitFor(() => expect(view.handlers).not.toBeNull());

beforeEach(() => {
  i18n.lang = "en";
  view.works = true;
  view.sight = "seen";
  view.handlers = null;
  localStorage.clear();
});
afterEach(cleanup);

describe("full mouth screen", () => {
  it("offers all 32 teeth, finds one by name and names its surfaces", async () => {
    render(lab(false));
    await ready();
    expect(screen.getAllByRole("button", { name: /^[1-4][1-8] / })).toHaveLength(32);
    fireEvent.change(screen.getByLabelText("Search by FDI number or name"), {
      target: { value: "upper right first molar" },
    });
    fireEvent.click(button("16 · Upper right first molar"));
    expect(screen.getByText(/Upper arch, quadrant 1/)).toBeTruthy();
    expect(button("Palatal")).toBeTruthy();
    fireEvent.click(button("Return to full mouth"));
    expect(screen.getByText("Select a tooth on the model or chart.")).toBeTruthy();
  });

  it("marks unbuilt instruments as not available and searches in Arabic", async () => {
    i18n.lang = "ar";
    render(lab(false));
    await ready();
    fireEvent.change(screen.getByLabelText("ابحث عن أداة"), { target: { value: "ملقط" } });
    expect(screen.getByText("غير متاحة")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "التقط" })).toBeNull();
  });

  it("keeps the chart and search when 3D cannot start", async () => {
    view.works = false;
    render(lab(false));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("WebGL"));
    fireEvent.click(button("46 Lower right first molar"));
    expect(screen.getByText(/Lower arch, quadrant 4/)).toBeTruthy();
  });
});

describe("mirror exercise", () => {
  it("counts a find only on the right surface and through the mirror", async () => {
    const onAttempt = vi.fn();
    const onComplete = vi.fn();
    render(lab(true, onAttempt, onComplete));
    await ready();
    fireEvent.click(button(/^Tooth 46/));
    const report = () => fireEvent.click(button("I see the mark in the mirror"));
    const tap = (viaMirror: boolean) =>
      act(() => view.handlers!.onPick({ fdi: 46, surface: "lingual", viaMirror, onFinding: true }));
    report();
    expect(message()).toContain("choose the surface");
    fireEvent.click(screen.getByLabelText("Buccal"));
    report();
    expect(message()).toContain("No mark is recorded");
    fireEvent.click(screen.getByLabelText("Lingual"));
    report();
    expect(message()).toContain("Pick up the mouth mirror");
    tap(false);
    expect(message()).toContain("indirect view");
    fireEvent.click(screen.getAllByRole("button", { name: "Pick up" })[0]!);
    view.sight = "outside-mirror";
    report();
    expect(message()).toContain("does not show that part yet");
    expect(onComplete).not.toHaveBeenCalled();
    view.sight = "seen";
    report();
    expect(message()).toContain("Correct");
    expect(onAttempt).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete.mock.calls[0]![0]).toBe(46);
    fireEvent.click(button("Try again with the mark moved"));
    expect(screen.queryByText(/Completed in/)).toBeNull();
  });
});

describe("tooth skill map", () => {
  it("records only attempts, completions and time, and suggests from them", () => {
    let skills = recordAttempt(EMPTY_SKILLS, 16);
    skills = recordAttempt(skills, 16);
    skills = recordCompletion(skills, 16, 42_000);
    expect(saveSkills("a", skills)).toBe(true);
    expect(loadSkills("a").teeth["16"]).toMatchObject({
      attempts: 2,
      completions: 1,
      bestMs: 42_000,
    });
    expect(loadSkills("b")).toEqual(EMPTY_SKILLS);
    render(<SkillMap skills={skills} />);
    expect(screen.getByText(/Repeat 16: 1 of 2 attempts/)).toBeTruthy();
    expect(screen.getByText(/Try the mirror exercise on 46/)).toBeTruthy();
    fireEvent.click(button(/^11 .*no exercise for this tooth yet/));
    expect(screen.getByRole("status").textContent).toContain("no exercise");
    localStorage.setItem(skillsKey("a"), "{broken");
    expect(loadSkills("a")).toEqual(EMPTY_SKILLS);
  });
});
