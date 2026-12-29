/**
 * Webcam hand landmarks, worked out on this device. The library, its WebAssembly and the model are
 * all served by this app and fetched only when the camera is started. Nothing is recorded or sent.
 */
import type { HandLandmarker } from "@mediapipe/tasks-vision";
import loaderUrl from "@mediapipe/tasks-vision/vision_wasm_internal.js?url";
import wasmUrl from "@mediapipe/tasks-vision/vision_wasm_internal.wasm?url";
import type { Landmark } from "./gestures";

export type CameraProblem =
  "insecure" | "unsupported" | "denied" | "no-camera" | "busy" | "model" | "ended" | "failed";

export class CameraError extends Error {
  constructor(readonly problem: CameraProblem) {
    super(problem);
  }
}

export const MODEL_PATH = `${import.meta.env.BASE_URL}models/hand_landmarker.task`;
/** At most about 20 inferences a second. */
const EVERY_MS = 50;
const STALL_MS = 500;

export type HandFrame = (hand: Landmark[] | null, time: number, aspect: number) => void;

async function createLandmarker(delegate: "GPU" | "CPU") {
  const { HandLandmarker } = await import("@mediapipe/tasks-vision");
  return HandLandmarker.createFromOptions(
    { wasmLoaderPath: loaderUrl, wasmBinaryPath: wasmUrl },
    {
      baseOptions: { modelAssetPath: MODEL_PATH, delegate },
      runningMode: "VIDEO",
      numHands: 1,
      minHandDetectionConfidence: 0.6,
      minHandPresenceConfidence: 0.6,
      minTrackingConfidence: 0.5,
    },
  );
}

function problemOf(error: unknown): CameraProblem {
  const name = (error as { name?: string } | null)?.name;
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "no-camera";
  if (name === "NotReadableError" || name === "AbortError") return "busy";
  return "failed";
}

/**
 * Starts the camera and the model. Aborting `signal` at any time, also while starting, turns the
 * camera off, closes the model and ends the frame loop.
 */
export async function startHandCamera(
  video: HTMLVideoElement,
  onFrame: HandFrame,
  onProblem: (problem: CameraProblem) => void,
  signal: AbortSignal,
  onStage?: (stage: "loading" | "running") => void,
) {
  if (!window.isSecureContext) throw new CameraError("insecure");
  if (!navigator.mediaDevices?.getUserMedia) throw new CameraError("unsupported");
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
      audio: false,
    });
  } catch (error) {
    throw new CameraError(problemOf(error));
  }
  let model: HandLandmarker | null = null;
  let frame = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    for (const track of stream.getTracks()) track.stop();
    model?.close();
    model = null;
    video.srcObject = null;
  };
  if (signal.aborted) {
    stop();
    return;
  }
  signal.addEventListener("abort", stop, { once: true });

  let delegate: "GPU" | "CPU" = "GPU";
  async function load() {
    try {
      return await createLandmarker(delegate);
    } catch (error) {
      if (delegate === "CPU") throw error;
      delegate = "CPU";
      return createLandmarker(delegate);
    }
  }
  try {
    video.srcObject = stream;
    await video.play();
    onStage?.("loading");
    const made = await load();
    if (signal.aborted) {
      made.close();
      return;
    }
    model = made;
  } catch {
    if (signal.aborted) return;
    stop();
    throw new CameraError("model");
  }
  for (const track of stream.getVideoTracks())
    track.addEventListener("ended", () => {
      if (!signal.aborted) onProblem("ended");
    });
  onStage?.("running");

  let ran = 0;
  let seen = -1;
  let fresh = performance.now();
  let restarting = false;
  const loop = () => {
    if (signal.aborted) return;
    frame = requestAnimationFrame(loop);
    const now = performance.now();
    if (!model || restarting || now - ran < EVERY_MS) return;
    if (video.currentTime === seen) {
      if (now - fresh > STALL_MS) onFrame(null, now, 4 / 3);
      return;
    }
    ran = now;
    seen = video.currentTime;
    fresh = now;
    try {
      const hand = model.detectForVideo(video, now).landmarks[0] ?? null;
      onFrame(hand, now, video.videoWidth / video.videoHeight || 4 / 3);
    } catch {
      onFrame(null, now, 4 / 3);
      if (delegate === "CPU") return onProblem("model");
      // Some graphics drivers accept the model and then fail: carry on without them.
      restarting = true;
      delegate = "CPU";
      model.close();
      model = null;
      createLandmarker("CPU")
        .then((made) => {
          if (signal.aborted) made.close();
          else model = made;
          restarting = false;
        })
        .catch(() => onProblem("model"));
    }
  };
  loop();
}
