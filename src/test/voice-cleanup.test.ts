import { afterEach, describe, expect, it, vi } from "vitest";
import { startBrowserVoiceCapture } from "@/lib/voice";
afterEach(() => vi.unstubAllGlobals());
describe("microphone resource cleanup", () => {
  it.each(["construct", "start"])("releases capture if recording fails at %s", async (failure) => {
    const stop = vi.fn();
    vi.stubGlobal("navigator", {
      mediaDevices: { getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop }] })) },
    });
    vi.stubGlobal(
      "MediaRecorder",
      class {
        constructor() {
          if (failure === "construct") throw new Error("Recorder unavailable");
        }
        start() {
          throw new Error("Recorder unavailable");
        }
      },
    );
    await expect(
      startBrowserVoiceCapture({ onReady: vi.fn(), onTooShort: vi.fn() }),
    ).rejects.toThrow("Recorder unavailable");
    expect(stop).toHaveBeenCalledOnce();
  });
});
