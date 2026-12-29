import { describe, expect, it } from "vitest";
import { GESTURE, aimPoint, createGestures, pinchRatio, type Landmark } from "@/lib/hand/gestures";
import { createInputOwner } from "@/lib/interaction/input";

/** A hand whose index tip is at (x, y) in the camera picture, with the pinch gap given. */
function hand(x = 0.5, y = 0.5, gap = 0.12, roll = 0): Landmark[] {
  const points = Array.from({ length: 21 }, () => ({ x, y: y + 0.1 }));
  points[0] = { x, y: y + 0.25 };
  points[9] = { x: x + Math.sin(roll) * 0.15, y: y + 0.25 - Math.cos(roll) * 0.15 };
  points[5] = { x: x - 0.03, y: y + 0.1 };
  points[17] = { x: x + 0.03, y: y + 0.1 };
  points[8] = { x, y };
  points[4] = { x: x + gap / (4 / 3), y };
  return points;
}
const OPEN = 0.15;
const SHUT = 0.01;

function player() {
  const gestures = createGestures();
  let time = 0;
  const play = (points: Landmark[] | null, frames = 1, step = 50) => {
    const types: string[] = [];
    for (let i = 0; i < frames; i++)
      for (const event of gestures.frame(points, (time += step))) types.push(event.type);
    return types;
  };
  return { gestures, play };
}

describe("hand gestures", () => {
  it("measures the pinch against the palm, so distance from the camera does not matter", () => {
    const near = hand();
    const far = near.map((p) => ({ x: 0.5 + (p.x - 0.5) / 2, y: 0.5 + (p.y - 0.5) / 2 }));
    expect(pinchRatio(far, 4 / 3)).toBeCloseTo(pinchRatio(near, 4 / 3), 6);
  });

  it("mirrors the picture and stretches its middle to the edges of the view", () => {
    expect(aimPoint(hand(0.15, 0.15))).toEqual({ x: 1, y: 0 });
    expect(aimPoint(hand(0.85, 0.85)).x).toBeCloseTo(0, 9);
    expect(aimPoint(hand(0.85, 0.85)).y).toBe(1);
    expect(aimPoint(hand(0.99, 0.01))).toEqual({ x: 0, y: 0 });
  });

  it("grabs only after an open hand and several pinched frames", () => {
    const { play } = player();
    expect(play(hand(0.5, 0.5, SHUT), 6)).not.toContain("grab");
    play(hand(0.5, 0.5, OPEN), 2);
    expect(play(hand(0.5, 0.5, SHUT), GESTURE.grabFrames - 1)).not.toContain("grab");
    expect(play(hand(0.5, 0.5, SHUT))).toEqual(["grab"]);
  });

  it("does not flicker between the two limits, and releases when the hand opens", () => {
    const { play } = player();
    play(hand(0.5, 0.5, OPEN), 2);
    play(hand(0.5, 0.5, SHUT), 3);
    const between = hand(0.5, 0.5, 0.06);
    const ratio = pinchRatio(between, 4 / 3);
    expect(ratio).toBeGreaterThan(GESTURE.grabBelow);
    expect(ratio).toBeLessThan(GESTURE.releaseAbove);
    expect(play(between, 5)).toEqual(Array(5).fill("move"));
    expect(play(hand(0.5, 0.5, OPEN), 2)).toEqual(["release"]);
  });

  it("smooths movement, reports the wrist roll and treats a long gap as a loss", () => {
    const second = player();
    second.play(hand(0.5, 0.5, OPEN), 2);
    second.play(hand(0.5, 0.5, SHUT), 3);
    const [event] = second.gestures.frame(hand(0.3, 0.5, SHUT, 0.2), 300);
    if (event?.type !== "move") throw new Error("expected a move");
    expect(event.at.x).toBeGreaterThan(0.5);
    expect(event.at.x).toBeLessThan(aimPoint(hand(0.3)).x);
    expect(Math.abs(event.twist)).toBeGreaterThan(0.1);
    // A long gap between frames is a loss, not a jump.
    expect(second.gestures.frame(hand(0.3, 0.5, SHUT), 5000)[0]).toEqual({ type: "lost" });
  });

  it("lets go at once when the hand is lost, and grabs nothing when it returns closed", () => {
    const { play } = player();
    play(hand(0.5, 0.5, OPEN), 2);
    play(hand(0.5, 0.5, SHUT), 3);
    expect(play(null)).toEqual(["lost"]);
    expect(play(null)).toEqual([]);
    expect(play(hand(0.5, 0.5, SHUT), 8)).not.toContain("grab");
  });
});

describe("one input owner", () => {
  it("gives the view to one source until it lets go", () => {
    const owner = createInputOwner();
    expect(owner.claim("pointer:1")).toBe(true);
    expect(owner.claim("hand")).toBe(false);
    owner.release("hand");
    expect(owner.current).toBe("pointer:1");
    owner.release("pointer:1");
    expect(owner.claim("hand")).toBe(true);
  });
});
