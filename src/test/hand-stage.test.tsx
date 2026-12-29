import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Landmark } from "@/lib/hand/gestures";

vi.mock("@/lib/i18n", () => ({ useI18n: () => ({ tr: (en: string) => en }) }));
const camera = vi.hoisted(() => ({
  frame: null as ((hand: Landmark[] | null, time: number, aspect: number) => void) | null,
  signal: null as AbortSignal | null,
  problem: null as string | null,
  /** Holds the model back until the test lets it arrive or fail. */
  wait: null as Promise<void> | null,
}));
vi.mock("@/lib/hand/tracker", () => ({
  startHandCamera: async (
    _: unknown,
    onFrame: typeof camera.frame,
    __: unknown,
    signal: AbortSignal,
    onStage: (stage: string) => void,
  ) => {
    if (camera.problem) throw Object.assign(new Error(), { problem: camera.problem });
    camera.frame = onFrame;
    camera.signal = signal;
    onStage("loading");
    await camera.wait;
    onStage("running");
  },
}));

import { HandStage } from "@/components/vr/hand-stage";
import { Headset } from "@/components/vr/mouth/headset";

const scene = {
  aim: vi.fn(() => "46"),
  grab: vi.fn(),
  move: vi.fn(),
  release: vi.fn(),
  cancel: vi.fn(),
};
const tool = vi.fn();
const lost = vi.fn();
const stage = () => (
  <HandStage target={scene} hud={[{ id: "a", label: "Tool", run: tool }]} onLost={lost}>
    <div />
  </HandStage>
);
let time = 0;
function hand(shut: boolean) {
  const points = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.6 }));
  points[0] = { x: 0.5, y: 0.75 };
  points[8] = { x: 0.5, y: 0.5 };
  points[4] = { x: shut ? 0.505 : 0.62, y: 0.5 };
  return points;
}
const show = (points: Landmark[] | null, frames = 3) =>
  act(() => {
    for (let i = 0; i < frames; i++) camera.frame!(points, (time += 50), 4 / 3);
  });
async function start() {
  fireEvent.click(screen.getByRole("button", { name: /Start camera/ }));
  await waitFor(() => expect(screen.getByRole("toolbar")).toBeTruthy());
}
/** Puts the tool button in the middle of the view, under the hand, or out of its way. */
const toolUnderHand = (under: boolean) => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    const button = this.textContent === "Tool" && this.tagName === "BUTTON";
    const [left, size] = button ? [under ? 40 : 500, 20] : [0, 100];
    return {
      left,
      top: left,
      right: left + size,
      bottom: left + size,
      width: size,
      height: size,
    } as DOMRect;
  });
};

beforeEach(() => {
  camera.frame = camera.signal = camera.problem = camera.wait = null;
  vi.clearAllMocks();
  // jsdom has no 2D drawing; the skeleton is checked in a real browser.
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("camera hand on a 3D view", () => {
  it("holds, moves and releases the scene with a pinch", async () => {
    toolUnderHand(false);
    render(stage());
    await start();
    await show(hand(false));
    await show(hand(true));
    await show(hand(false));
    expect(scene.grab).toHaveBeenCalledOnce();
    expect(scene.release).toHaveBeenCalledOnce();
    expect(tool).not.toHaveBeenCalled();
  });

  it("presses a tool in the view without touching the scene behind it", async () => {
    toolUnderHand(true);
    render(stage());
    await start();
    await show(hand(false));
    await show(hand(true), 6);
    await show(hand(false));
    expect(tool).toHaveBeenCalledOnce();
    expect(scene.grab).not.toHaveBeenCalled();
    expect(scene.release).not.toHaveBeenCalled();
  });

  it("cancels, and does not release, when the hand is lost", async () => {
    toolUnderHand(false);
    render(stage());
    await start();
    await show(hand(false));
    await show(hand(true));
    await show(null, 1);
    expect(scene.cancel).toHaveBeenCalled();
    expect(scene.release).not.toHaveBeenCalled();
    expect(lost).toHaveBeenCalled();
  });

  it("stops the camera on request and when the activity is left", async () => {
    const view = render(stage());
    await start();
    const first = camera.signal!;
    fireEvent.click(screen.getByRole("button", { name: /Stop camera/ }));
    expect(first.aborted).toBe(true);
    await start();
    view.unmount();
    expect(camera.signal!.aborted).toBe(true);
  });

  it("explains a refused camera and leaves the other controls", async () => {
    camera.problem = "denied";
    render(stage());
    fireEvent.click(screen.getByRole("button", { name: /Start camera/ }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/refused/));
    expect(screen.queryByRole("toolbar")).toBeNull();
  });
});

describe("loading and failure messages", () => {
  const press = () => fireEvent.click(screen.getByRole("button", { name: /Start camera/ }));

  it("shows no error while the model is still loading, or once it has loaded", async () => {
    let arrive!: () => void;
    camera.wait = new Promise((resolve) => (arrive = resolve));
    render(stage());
    press();
    await waitFor(() => expect(screen.getByText("Loading hand tracking…")).toBeTruthy());
    expect(screen.queryByRole("alert")).toBeNull();
    await act(async () => arrive());
    expect(screen.getByRole("toolbar")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("Loading hand tracking…")).toBeNull();
  });

  it("keeps a real load failure on screen, and clears it on the next attempt", async () => {
    let fail!: (error: unknown) => void;
    camera.wait = new Promise((_, reject) => (fail = reject));
    render(stage());
    press();
    await waitFor(() => expect(screen.getByText("Loading hand tracking…")).toBeTruthy());
    await act(async () => fail(Object.assign(new Error(), { problem: "model" })));
    expect(screen.getByRole("alert").textContent).toMatch(/could not load/);
    expect(screen.queryByText("Loading hand tracking…")).toBeNull();
    camera.wait = null;
    press();
    await waitFor(() => expect(screen.getByRole("toolbar")).toBeTruthy());
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("headset entry", () => {
  it("is offered only where the browser supports an immersive session", async () => {
    const props = { scene: () => null, ready: true, onSession: () => {} };
    const first = render(<Headset {...props} />);
    await waitFor(() => expect(screen.getByText(/No VR headset/)).toBeTruthy());
    first.unmount();
    Object.defineProperty(navigator, "xr", {
      configurable: true,
      value: { isSessionSupported: async () => true },
    });
    render(<Headset {...props} />);
    await waitFor(() => expect(screen.getByRole("button", { name: /Enter VR/ })).toBeTruthy());
    Reflect.deleteProperty(navigator, "xr");
  });
});
