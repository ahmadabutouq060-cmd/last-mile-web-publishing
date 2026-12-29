/**
 * The shared way of touching a 3D view. Mouse, touch, camera hand and headset controller all go
 * through these verbs, and only one of them can hold the scene at a time.
 */
export type Point = { x: number; y: number };

export function createInputOwner() {
  let owner: string | null = null;
  return {
    /** True when `source` now holds the scene (or already did). */
    claim(source: string) {
      if (owner !== null && owner !== source) return false;
      owner = source;
      return true;
    },
    release(source: string) {
      if (owner === source) owner = null;
    },
    owns: (source: string) => owner === source,
    get current() {
      return owner;
    },
  };
}

/** A 3D view as a camera hand sees it. Points run from 0 to 1 across the view. */
export type HandTarget = {
  /** What is under the cursor, as a short name, or null. */
  aim: (at: Point) => string | null;
  grab: (at: Point) => void;
  /** `twist` is how far the hand has rolled since the last call, in radians. */
  move: (at: Point, twist: number) => void;
  release: () => void;
  /** The hand was lost: let go without selecting or cutting anything. */
  cancel: () => void;
};
