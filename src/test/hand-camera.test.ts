// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const model = vi.hoisted(() => ({ create: vi.fn(), close: vi.fn() }));
vi.mock("@mediapipe/tasks-vision", () => ({
  HandLandmarker: { createFromOptions: model.create },
}));

import { startHandCamera } from "@/lib/hand/tracker";

const track = { stop: vi.fn(), addEventListener: vi.fn() };
const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
const getUserMedia = vi.fn();
const video = () => ({ play: vi.fn(), srcObject: null }) as unknown as HTMLVideoElement;
const start = (signal = new AbortController().signal) =>
  startHandCamera(video(), vi.fn(), vi.fn(), signal);

beforeEach(() => {
  vi.stubGlobal("isSecureContext", true);
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia },
  });
  getUserMedia.mockReset().mockResolvedValue(stream);
  model.create.mockReset().mockResolvedValue({ close: model.close });
  model.close.mockReset();
  track.stop.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe("camera lifecycle", () => {
  it("refuses an insecure page without asking for the camera", async () => {
    vi.stubGlobal("isSecureContext", false);
    await expect(start()).rejects.toMatchObject({ problem: "insecure" });
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it.each([
    ["NotAllowedError", "denied"],
    ["NotFoundError", "no-camera"],
    ["NotReadableError", "busy"],
  ])("names a %s", async (name, problem) => {
    getUserMedia.mockRejectedValue(Object.assign(new Error(), { name }));
    await expect(start()).rejects.toMatchObject({ problem });
    expect(model.create).not.toHaveBeenCalled();
  });

  it("falls back to the processor when the graphics delegate fails", async () => {
    model.create.mockRejectedValueOnce(new Error("no GPU"));
    const abort = new AbortController();
    await start(abort.signal);
    expect(model.create.mock.calls.map((call) => call[1].baseOptions.delegate)).toEqual([
      "GPU",
      "CPU",
    ]);
    abort.abort();
    expect(track.stop).toHaveBeenCalled();
    expect(model.close).toHaveBeenCalledOnce();
  });

  it("turns the camera off when the model cannot load", async () => {
    model.create.mockRejectedValue(new Error("404"));
    await expect(start()).rejects.toMatchObject({ problem: "model" });
    expect(track.stop).toHaveBeenCalled();
  });

  it("closes a model that arrives after the camera was stopped", async () => {
    let arrive!: (value: unknown) => void;
    model.create.mockReturnValue(new Promise((resolve) => (arrive = resolve)));
    const abort = new AbortController();
    const running = start(abort.signal);
    await vi.waitFor(() => expect(model.create).toHaveBeenCalled());
    abort.abort();
    arrive({ close: model.close });
    await running;
    expect(track.stop).toHaveBeenCalled();
    expect(model.close).toHaveBeenCalledOnce();
  });
});
