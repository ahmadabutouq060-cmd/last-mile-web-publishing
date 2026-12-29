/**
 * Shape and caries-removal arithmetic for the simplified molar. No graphics library here, so the
 * exercise logic can be tested on its own. Units are arbitrary; y points towards the biting surface.
 */
export const CROWN_HEIGHT = 1.8;
export const ENAMEL_THICKNESS = 0.35;

/** A rounded-square cross-section of the crown at angle theta. */
export function outline(theta: number): { x: number; z: number } {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  return {
    x: 1.3 * Math.sign(c) * Math.abs(c) ** (2 / 3),
    z: 1.1 * Math.sign(s) * Math.abs(s) ** (2 / 3),
  };
}

/** How wide the crown is at height fraction s (0 = neck of the tooth, 1 = edge of the top). */
export function bulge(s: number): number {
  return 0.84 + 0.22 * Math.sin(Math.PI * 0.75 * s);
}

const bump = (dx: number, dz: number, spread: number) =>
  Math.exp(-(dx * dx + dz * dz) / (spread * spread));

/** Height of the outer enamel on the biting surface: four cusps and the fissures between them. */
export function occlusalHeight(x: number, z: number): number {
  let y = CROWN_HEIGHT;
  for (const cx of [-0.62, 0.62])
    for (const cz of [-0.52, 0.52]) y += 0.42 * bump(x - cx, z - cz, 0.42);
  y -= 0.12 * Math.exp(-(z * z) / 0.012);
  y -= 0.08 * Math.exp(-(x * x) / 0.012);
  return y;
}

export const LESION = { x: 0.28, z: 0.12, radius: 0.42, depth: 0.55 } as const;

/** How deep the simulated caries reaches below the surface at this spot (0 = healthy). */
export function lesionDepth(x: number, z: number): number {
  const dx = x - LESION.x;
  const dz = z - LESION.z;
  const radius = LESION.radius * (1 + 0.12 * Math.sin(3 * Math.atan2(dz, dx)));
  const q = (dx * dx + dz * dz) / (radius * radius);
  return q < 1 ? LESION.depth * (1 - q) ** 0.6 : 0;
}

export type Instrument = "mirror" | "explorer" | "excavator" | "bur";
export type ToolResult = "removed" | "healthy" | "enamel" | "no-effect";

const CELLS = 48;
const SPAN = LESION.radius * 1.2;
const CELL = (SPAN * 2) / CELLS;
const SIZE = CELLS + 1;
const cellX = (i: number) => LESION.x - SPAN + i * CELL;
const cellZ = (j: number) => LESION.z - SPAN + j * CELL;

/** Depth already removed, on a grid over the lesion. The 3D surfaces are drawn from this. */
export class LesionField {
  readonly carious = new Float32Array(SIZE * SIZE);
  readonly removed = new Float32Array(SIZE * SIZE);
  private total = 0;

  constructor() {
    for (let j = 0; j < SIZE; j++)
      for (let i = 0; i < SIZE; i++) {
        const depth = lesionDepth(cellX(i), cellZ(j));
        this.carious[j * SIZE + i] = depth;
        this.total += depth;
      }
  }

  reset() {
    this.removed.fill(0);
  }

  /** Share of the carious volume that has actually been cut away, from 0 to 1. */
  progress(): number {
    let done = 0;
    for (const depth of this.removed) done += depth;
    // Rounding in the sum must not leave a finished cavity at 99.99999%.
    const share = done / this.total;
    return share > 0.99999 ? 1 : share;
  }

  /** Depth removed at any point, interpolated between the four nearest grid cells. */
  removedAt(x: number, z: number): number {
    return this.sample(this.removed, x, z);
  }

  /** Carious tissue still left at a point; sampled like removedAt, so a clean cavity reads zero. */
  remainingAt(x: number, z: number): number {
    return this.sample(this.carious, x, z) - this.sample(this.removed, x, z);
  }

  private sample(values: Float32Array, x: number, z: number): number {
    const u = (x - cellX(0)) / CELL;
    const v = (z - cellZ(0)) / CELL;
    if (u < 0 || v < 0 || u >= CELLS || v >= CELLS) return 0;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const fu = u - i;
    const fv = v - j;
    const at = (a: number, b: number) => values[b * SIZE + a]!;
    return (
      at(i, j) * (1 - fu) * (1 - fv) +
      at(i + 1, j) * fu * (1 - fv) +
      at(i, j + 1) * (1 - fu) * fv +
      at(i + 1, j + 1) * fu * fv
    );
  }

  apply(x: number, z: number, instrument: Instrument): ToolResult {
    if (instrument !== "bur" && instrument !== "excavator") return "no-effect";
    const reach = instrument === "bur" ? 0.14 : 0.17;
    let removed = false;
    let touchedCaries = false;
    for (let j = 0; j < SIZE; j++)
      for (let i = 0; i < SIZE; i++) {
        const d2 = (cellX(i) - x) ** 2 + (cellZ(j) - z) ** 2;
        if (d2 > reach * reach) continue;
        const k = j * SIZE + i;
        const left = this.carious[k]! - this.removed[k]!;
        if (left <= 0) continue;
        touchedCaries = true;
        // The hand excavator only lifts softened dentine; intact enamel needs the bur.
        if (instrument === "excavator" && this.removed[k]! < ENAMEL_THICKNESS - 1e-3) continue;
        const step = 0.1 * (1 - (0.5 * d2) / (reach * reach));
        this.removed[k] = this.removed[k]! + Math.min(step, left);
        removed = true;
      }
    // Specks too small to aim at are cleared once the cavity is all but clean.
    if (removed && this.progress() >= 0.97) this.removed.set(this.carious);
    return removed ? "removed" : touchedCaries ? "enamel" : "healthy";
  }
}
