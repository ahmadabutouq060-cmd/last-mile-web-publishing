import type { Point } from "@/lib/interaction/input";

/** Turns 21 hand landmarks per frame into aim, grab, move and release. No camera or DOM here. */
export type Landmark = { x: number; y: number };

export type GestureEvent =
  | { type: "aim"; at: Point }
  | { type: "grab"; at: Point }
  | { type: "move"; at: Point; twist: number }
  | { type: "release"; at: Point }
  | { type: "lost" };

export const GESTURE = {
  /** Thumb to index distance as a share of palm size. Two limits, so that it cannot flicker. */
  grabBelow: 0.32,
  releaseAbove: 0.52,
  grabFrames: 3,
  releaseFrames: 2,
  /** How much of the newest position is taken each frame. */
  follow: 0.5,
  /** A longer gap between frames than this counts as losing the hand. */
  staleMs: 500,
  /** The edge of the camera picture that is left out, so that the view's edges can be reached. */
  margin: 0.15,
} as const;

const WRIST = 0;
const THUMB_TIP = 4;
const INDEX_BASE = 5;
const INDEX_TIP = 8;
const MIDDLE_BASE = 9;
const LITTLE_BASE = 17;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** Pinch distance relative to the palm; `aspect` is the picture's width over its height. */
export function pinchRatio(hand: readonly Landmark[], aspect: number) {
  const gap = (a: number, b: number) =>
    Math.hypot((hand[a]!.x - hand[b]!.x) * aspect, hand[a]!.y - hand[b]!.y);
  // The longer of the palm's length and width, so that a tilted hand does not look pinched.
  const palm = Math.max(gap(WRIST, MIDDLE_BASE), gap(INDEX_BASE, LITTLE_BASE) * 1.4);
  return palm > 0 ? gap(THUMB_TIP, INDEX_TIP) / palm : Infinity;
}

/** The index finger tip as a place in the view, mirrored like the preview picture. */
export function aimPoint(hand: readonly Landmark[]): Point {
  const span = 1 - 2 * GESTURE.margin;
  return {
    x: clamp((1 - hand[INDEX_TIP]!.x - GESTURE.margin) / span),
    y: clamp((hand[INDEX_TIP]!.y - GESTURE.margin) / span),
  };
}

export function createGestures() {
  let held = false;
  /** A grab needs an open hand first, so that a hand reappearing closed grabs nothing. */
  let armed = false;
  let count = 0;
  let smooth: Point | null = null;
  /** Where the finger was as the pinch began; closing the fingers moves the tip a little. */
  let start: Point | null = null;
  let offset: Point = { x: 0, y: 0 };
  let roll = 0;
  let last = 0;

  function reset(): GestureEvent[] {
    const was = held;
    held = false;
    armed = false;
    count = 0;
    smooth = null;
    return was ? [{ type: "lost" }] : [];
  }

  function frame(hand: readonly Landmark[] | null, time: number, aspect = 4 / 3): GestureEvent[] {
    const stale = smooth !== null && time - last > GESTURE.staleMs;
    last = time;
    if (!hand || hand.length < 21) {
      const tracked = smooth !== null;
      const events = reset();
      return events.length || !tracked ? events : [{ type: "lost" }];
    }
    const before = stale ? reset() : [];
    const raw = aimPoint(hand);
    smooth = smooth
      ? {
          x: smooth.x + (raw.x - smooth.x) * GESTURE.follow,
          y: smooth.y + (raw.y - smooth.y) * GESTURE.follow,
        }
      : raw;
    const ratio = pinchRatio(hand, aspect);
    const turned = Math.atan2(
      -(hand[MIDDLE_BASE]!.y - hand[WRIST]!.y),
      -(hand[MIDDLE_BASE]!.x - hand[WRIST]!.x) * aspect,
    );
    const at = () => ({ x: clamp(smooth!.x + offset.x), y: clamp(smooth!.y + offset.y) });

    if (!held) {
      if (ratio > GESTURE.releaseAbove) armed = true;
      if (armed && ratio < GESTURE.grabBelow) {
        if (count === 0) start = smooth;
        count += 1;
      } else count = 0;
      if (count >= GESTURE.grabFrames) {
        held = true;
        count = 0;
        offset = { x: start!.x - smooth.x, y: start!.y - smooth.y };
        roll = turned;
        return [...before, { type: "grab", at: at() }];
      }
      // While the pinch is being confirmed the cursor stays where it began.
      return [...before, { type: "aim", at: count ? start! : smooth }];
    }

    count = ratio > GESTURE.releaseAbove ? count + 1 : 0;
    if (count >= GESTURE.releaseFrames) {
      held = false;
      count = 0;
      return [...before, { type: "release", at: at() }];
    }
    // Opening fingers are not followed, so that letting go does not drag.
    if (count) return before;
    let twist = turned - roll;
    twist = Math.atan2(Math.sin(twist), Math.cos(twist));
    roll = turned;
    return [...before, { type: "move", at: at(), twist }];
  }

  return { frame, reset };
}
