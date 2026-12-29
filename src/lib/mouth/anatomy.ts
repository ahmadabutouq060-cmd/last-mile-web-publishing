import * as THREE from "three";
import { TEETH, type Arch, type Surface, type Tooth } from "./teeth";

/**
 * A simplified, computer-made mouth. Units are roughly millimetres. +x is the patient's left,
 * +y is up and +z is towards the front of the mouth.
 */
export const OPENING = 13;
const ARCHES: Record<Arch, { width: number; depth: number }> = {
  upper: { width: 32, depth: 50 },
  lower: { width: 29, depth: 49 },
};

/** A point of the dental arch for the patient's left half (t = 0 at the midline). */
function archPoint(arch: Arch, t: number) {
  const { width, depth } = ARCHES[arch];
  return { x: width * Math.sin(t), z: depth * Math.cos(t) - depth / 2 };
}

/** The point a given distance along the arch from the midline. */
function alongArch(arch: Arch, distance: number) {
  let t = 0;
  let walked = 0;
  let here = archPoint(arch, 0);
  while (walked < distance) {
    t += 0.004;
    const next = archPoint(arch, t);
    walked += Math.hypot(next.x - here.x, next.z - here.z);
    here = next;
  }
  const ahead = archPoint(arch, t + 0.004);
  const length = Math.hypot(ahead.x - here.x, ahead.z - here.z);
  return { ...here, tx: (ahead.x - here.x) / length, tz: (ahead.z - here.z) / length };
}

type Cusp = readonly [a: number, b: number, height: number, spread: number];
type Shape = {
  /** Mesiodistal width, faciolingual depth and crown height. */
  width: number;
  depth: number;
  height: number;
  roots: readonly (readonly [a: number, b: number, length: number])[];
  cusps?: readonly Cusp[];
  /** Grooves on the biting surface: along the arch (b = value) or across it (a = value). */
  grooves?: readonly (readonly [axis: "a" | "b", value: number, from: number, to: number])[];
};

const one = (length: number) => [[0, 0, length]] as const;
const upperMolarRoots = (length: number) =>
  [
    [-0.55, 0.55, length],
    [0.55, 0.55, length * 0.95],
    [0, -0.65, length * 1.05],
  ] as const;
const lowerMolarRoots = (length: number) =>
  [
    [-0.55, 0, length],
    [0.55, 0, length * 0.95],
  ] as const;

/** Sizes, cusps and roots by arch and by position from the midline. */
const SHAPES: Record<Arch, readonly Shape[]> = {
  upper: [
    { width: 8.6, depth: 7, height: 10.5, roots: one(13) },
    { width: 6.6, depth: 6, height: 9, roots: one(13) },
    { width: 7.6, depth: 8.2, height: 10.5, roots: one(17) },
    {
      width: 7,
      depth: 9.2,
      height: 8.5,
      roots: [
        [0, 0.55, 13],
        [0, -0.55, 12.5],
      ],
      cusps: [
        [-0.05, 0.55, 2.6, 0.42],
        [-0.1, -0.55, 2.0, 0.42],
      ],
      grooves: [["b", 0, -0.8, 0.8]],
    },
    {
      width: 6.8,
      depth: 9,
      height: 8,
      roots: one(14),
      cusps: [
        [0, 0.52, 2.0, 0.45],
        [0, -0.52, 1.9, 0.45],
      ],
      grooves: [["b", 0, -0.55, 0.55]],
    },
    {
      // Four cusps, joined by an oblique ridge from the front palatal to the back buccal cusp.
      width: 10.2,
      depth: 11.2,
      height: 7.5,
      roots: upperMolarRoots(13),
      cusps: [
        [-0.52, 0.55, 2.3, 0.36],
        [0.48, 0.55, 2.1, 0.34],
        [-0.42, -0.5, 2.5, 0.45],
        [0.58, -0.6, 1.3, 0.3],
        [0.05, 0.02, 1.1, 0.3],
      ],
      grooves: [
        ["a", -0.02, 0.25, 0.9],
        ["a", 0.28, -0.9, -0.2],
      ],
    },
    {
      width: 9.4,
      depth: 10.8,
      height: 7.2,
      roots: upperMolarRoots(12),
      cusps: [
        [-0.5, 0.52, 2.2, 0.38],
        [0.46, 0.52, 1.8, 0.34],
        [-0.4, -0.5, 2.3, 0.46],
        [0.55, -0.55, 0.8, 0.28],
      ],
      grooves: [
        ["a", -0.02, 0.2, 0.9],
        ["b", 0.02, -0.5, 0.4],
      ],
    },
    {
      // Third molars vary widely; this one has three blunt cusps and fused-looking roots.
      width: 8.4,
      depth: 10,
      height: 6.5,
      roots: [
        [-0.2, 0.2, 10],
        [0.2, -0.2, 10],
      ],
      cusps: [
        [-0.45, 0.45, 1.6, 0.36],
        [0.4, 0.45, 1.3, 0.34],
        [-0.05, -0.5, 1.7, 0.42],
      ],
      grooves: [["b", 0, -0.6, 0.6]],
    },
  ],
  lower: [
    { width: 5.2, depth: 6, height: 9, roots: one(12) },
    { width: 5.7, depth: 6.4, height: 9.5, roots: one(13) },
    { width: 6.8, depth: 7.8, height: 11, roots: one(16) },
    {
      // A tall buccal cusp and a much smaller lingual one.
      width: 7,
      depth: 7.8,
      height: 8.5,
      roots: one(14),
      cusps: [
        [-0.05, 0.4, 3.0, 0.5],
        [-0.1, -0.6, 1.0, 0.3],
      ],
      grooves: [["b", -0.25, -0.7, 0.7]],
    },
    {
      // The common three-cusp form: one buccal and two lingual cusps.
      width: 7.3,
      depth: 8.4,
      height: 8,
      roots: one(14.5),
      cusps: [
        [0, 0.5, 2.3, 0.45],
        [-0.45, -0.52, 1.9, 0.34],
        [0.45, -0.52, 1.5, 0.3],
      ],
      grooves: [
        ["b", 0, -0.75, 0.75],
        ["a", 0.05, -0.9, 0],
      ],
    },
    {
      width: 11,
      depth: 10.4,
      height: 7.5,
      roots: lowerMolarRoots(14),
      cusps: [
        [-0.55, 0.52, 2.2, 0.32],
        [0.08, 0.58, 2.0, 0.28],
        [0.65, 0.3, 1.6, 0.26],
        [-0.5, -0.55, 2.6, 0.32],
        [0.4, -0.55, 2.4, 0.32],
      ],
      grooves: [
        ["b", 0, -0.85, 0.85],
        ["a", -0.24, 0, 0.95],
        ["a", -0.04, -0.95, 0],
        ["a", 0.43, 0, 0.95],
      ],
    },
    {
      // Four even cusps divided by a cross-shaped groove.
      width: 10.4,
      depth: 10,
      height: 7,
      roots: lowerMolarRoots(13),
      cusps: [
        [-0.5, 0.5, 2.1, 0.36],
        [0.5, 0.5, 1.9, 0.36],
        [-0.5, -0.5, 2.4, 0.36],
        [0.5, -0.5, 2.2, 0.36],
      ],
      grooves: [
        ["b", 0, -0.95, 0.95],
        ["a", 0, -0.95, 0.95],
      ],
    },
    {
      width: 9.8,
      depth: 9.4,
      height: 6.5,
      roots: [
        [-0.25, 0, 11],
        [0.25, 0, 10.5],
      ],
      cusps: [
        [-0.45, 0.45, 1.7, 0.34],
        [0.35, 0.5, 1.4, 0.3],
        [-0.45, -0.45, 1.8, 0.34],
        [0.35, -0.45, 1.5, 0.3],
        [0.05, 0, 0.7, 0.2],
      ],
      grooves: [
        ["b", 0.12, -0.8, 0.8],
        ["a", -0.08, -0.8, 0.8],
      ],
    },
  ],
};

const clamp = (value: number, from = 0, to = 1) => Math.min(to, Math.max(from, value));
const smooth = (t: number) => {
  const c = clamp(t);
  return c * c * (3 - 2 * c);
};
/** Straight lines between [s, value] stops. */
function ramp(s: number, stops: readonly (readonly [number, number])[]) {
  for (let i = 1; i < stops.length; i++) {
    const [s1, v1] = stops[i]!;
    const [s0, v0] = stops[i - 1]!;
    if (s <= s1) return v0 + (v1 - v0) * smooth((s - s0) / (s1 - s0));
  }
  return stops[stops.length - 1]![1];
}

/** Height of the biting surface at a point (a mesial→distal, b lingual→facial, both -1..1). */
function biteHeight(tooth: Tooth, shape: Shape, a: number, b: number) {
  const { height } = shape;
  if (tooth.kind === "incisor") {
    // A straight cutting edge; the distal corner of lateral incisors is rounded.
    const round = tooth.position === 2 ? 1.8 : 0.7;
    return height - round * clamp(a) ** 4 - (tooth.position === 2 ? 0.6 : 0.2) * clamp(-a) ** 4;
  }
  if (tooth.kind === "canine") {
    // One pointed cusp, with a shorter mesial slope than distal slope.
    const slope = a < -0.1 ? (-0.1 - a) / 0.9 : (a + 0.1) / 1.1;
    return height - 3.2 * slope;
  }
  let y = height - 2.4;
  for (const [ca, cb, rise, spread] of shape.cusps!)
    y += rise * Math.exp(-((a - ca) ** 2 + (b - cb) ** 2) / (spread * spread));
  for (const [axis, value, from, to] of shape.grooves ?? []) {
    const [off, run] = axis === "a" ? [a - value, b] : [b - value, a];
    if (run >= from && run <= to) y -= 0.55 * Math.exp(-(off * off) / 0.006);
  }
  return y;
}

/** How wide and how deep the crown is at height fraction s, as a share of its full size. */
function profile(tooth: Tooth, s: number, facing: number): [number, number] {
  switch (tooth.kind) {
    case "incisor": {
      // Spade-shaped: widest at the edge and thinning to it, hollowed on the tongue side.
      const wide = ramp(s, [
        [0, 0.68],
        [0.6, 0.93],
        [1, 1],
      ]);
      const hollow = facing < 0 ? 0.3 * Math.sin(Math.PI * clamp((s - 0.3) / 0.65)) : 0;
      const deep = ramp(s, [
        [0, 0.9],
        [0.25, 1],
        [0.7, 0.55],
        [1, 0.16],
      ]);
      return [wide, deep * (1 - hollow)];
    }
    case "canine":
      return [
        ramp(s, [
          [0, 0.72],
          [0.6, 1],
          [1, 0.86],
        ]),
        ramp(s, [
          [0, 0.93],
          [0.3, 1],
          [1, 0.34],
        ]),
      ];
    default:
      return [
        ramp(s, [
          [0, tooth.kind === "molar" ? 0.84 : 0.74],
          [0.6, 1],
          [1, 0.86],
        ]),
        ramp(s, [
          [0, 0.88],
          [0.35, 1],
          [1, 0.76],
        ]),
      ];
  }
}

export type ToothModel = {
  tooth: Tooth;
  crown: THREE.Mesh;
  roots: THREE.Group;
  /** Surface of every crown vertex, so that one surface can be picked and highlighted. */
  surfaces: Surface[];
  /** The middle of the crown, and the unit directions out of its main surfaces. */
  centre: THREE.Vector3;
  directions: Record<Surface, THREE.Vector3>;
  size: { width: number; depth: number; height: number };
};

const ENAMEL = new THREE.Color("#f3eee0");
const NECK = new THREE.Color("#e2d3ab");
const ROOT = new THREE.Color("#d8ba8c");
const AROUND = 56;
const SIDE = 12;
const TOP = 10;

function frameFor(tooth: Tooth) {
  const before = SHAPES[tooth.arch].slice(0, tooth.position - 1);
  const shape = SHAPES[tooth.arch][tooth.position - 1]!;
  const distance = before.reduce((sum, s) => sum + s.width, 0) + shape.width / 2;
  const at = alongArch(tooth.arch, distance);
  const mirror = tooth.side === "left" ? 1 : -1;
  const biting = tooth.arch === "upper" ? -1 : 1;
  const distal = new THREE.Vector3(mirror * at.tx, 0, at.tz);
  // Perpendicular to the arch, pointing out towards the cheek or lips.
  const facial = new THREE.Vector3(-mirror * at.tz, 0, at.tx);
  const up = new THREE.Vector3(0, biting, 0);
  const origin = new THREE.Vector3(mirror * at.x, -biting * (OPENING + shape.height), at.z);
  const place = (u: number, v: number, w: number) =>
    origin.clone().addScaledVector(distal, u).addScaledVector(facial, v).addScaledVector(up, w);
  // A left-handed frame turns the triangles inside out, so their order is flipped back.
  const flipped = new THREE.Vector3().crossVectors(distal, facial).dot(up) < 0;
  return { shape, place, distal, facial, up, flipped };
}

function mesh(
  positions: number[],
  colors: number[],
  index: number[],
  flipped: boolean,
  roughness: number,
) {
  if (flipped)
    for (let i = 0; i < index.length; i += 3)
      [index[i + 1], index[i + 2]] = [index[i + 2]!, index[i + 1]!];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness,
      metalness: 0,
      side: THREE.DoubleSide,
    }),
  );
}

export function buildTooth(tooth: Tooth): ToothModel {
  const frame = frameFor(tooth);
  const { shape, place, flipped } = frame;
  const halfWidth = shape.width / 2;
  const halfDepth = shape.depth / 2;
  const roundness = tooth.kind === "molar" ? 3.4 : tooth.kind === "premolar" ? 2.5 : 2.1;
  // Upper molars are slightly diamond-shaped seen from the biting surface.
  const skew = tooth.kind === "molar" && tooth.arch === "upper" ? 0.14 : 0;
  const positions: number[] = [];
  const colors: number[] = [];
  const surfaces: Surface[] = [];
  const index: number[] = [];
  const rows = SIDE + TOP;
  const color = new THREE.Color();
  const point = (a: number, b: number, s: number, rise: number) => {
    const [wide, deep] = profile(tooth, s, b);
    const u = a * halfWidth * wide + skew * b * halfDepth;
    const p = place(u, b * halfDepth * deep, rise);
    positions.push(p.x, p.y, p.z);
    color.copy(NECK).lerp(ENAMEL, smooth((rise / shape.height) * 2));
    colors.push(color.r, color.g, color.b);
  };
  const edge = (theta: number) => {
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    return [
      Math.sign(c) * Math.abs(c) ** (2 / roundness),
      Math.sign(s) * Math.abs(s) ** (2 / roundness),
    ] as const;
  };
  for (let row = 0; row < rows; row++)
    for (let n = 0; n < AROUND; n++) {
      const theta = (n / AROUND) * Math.PI * 2;
      const [a, b] = edge(theta);
      if (row <= SIDE) {
        const s = row / SIDE;
        point(a, b, s, s * biteHeight(tooth, shape, a, b));
      } else {
        const inward = 1 - (row - SIDE) / TOP;
        point(a * inward, b * inward, 1, biteHeight(tooth, shape, a * inward, b * inward));
      }
      const c = Math.cos(theta);
      const s = Math.sin(theta);
      surfaces.push(
        row >= SIDE
          ? "occlusal"
          : Math.abs(s) >= Math.abs(c)
            ? s > 0
              ? "facial"
              : "lingual"
            : c > 0
              ? "distal"
              : "mesial",
      );
    }
  point(0, 0, 1, biteHeight(tooth, shape, 0, 0));
  surfaces.push("occlusal");
  for (let row = 0; row < rows - 1; row++)
    for (let n = 0; n < AROUND; n++) {
      const here = row * AROUND;
      const next = here + AROUND;
      const m = (n + 1) % AROUND;
      index.push(here + n, here + m, next + n, here + m, next + m, next + n);
    }
  for (let n = 0; n < AROUND; n++)
    index.push((rows - 1) * AROUND + n, (rows - 1) * AROUND + ((n + 1) % AROUND), rows * AROUND);
  const crown = mesh(positions, colors, index, flipped, 0.28);
  crown.userData = { fdi: tooth.fdi };

  const roots = new THREE.Group();
  for (const [a, b, length] of shape.roots) {
    const count = shape.roots.length;
    const spread = count === 1 ? 1 : 0.62;
    const rootPositions: number[] = [];
    const rootColors: number[] = [];
    const rootIndex: number[] = [];
    const rings = 10;
    const around = 16;
    for (let r = 0; r <= rings; r++) {
      const t = r / rings;
      const thin = 1 - 0.82 * t ** 2;
      for (let n = 0; n < around; n++) {
        const theta = (n / around) * Math.PI * 2;
        const u =
          a * halfWidth * (0.75 + 0.35 * t) + Math.cos(theta) * halfWidth * 0.66 * spread * thin;
        const v =
          b * halfDepth * (0.75 + 0.35 * t) +
          Math.sin(theta) * halfDepth * 0.72 * (count === 3 ? 0.62 : 0.9) * thin;
        const p = place(u, v, 0.4 - t * length);
        rootPositions.push(p.x, p.y, p.z);
        rootColors.push(ROOT.r, ROOT.g, ROOT.b);
      }
    }
    for (let r = 0; r < rings; r++)
      for (let n = 0; n < around; n++) {
        const here = r * around;
        const m = (n + 1) % around;
        rootIndex.push(here + n, here + around + n, here + m);
        rootIndex.push(here + m, here + around + n, here + around + m);
      }
    const root = mesh(rootPositions, rootColors, rootIndex, flipped, 0.7);
    root.userData = { fdi: tooth.fdi };
    roots.add(root);
  }

  const occlusal = frame.up.clone();
  return {
    tooth,
    crown,
    roots,
    surfaces,
    centre: place(0, 0, shape.height / 2),
    directions: {
      occlusal,
      facial: frame.facial.clone(),
      lingual: frame.facial.clone().negate(),
      mesial: frame.distal.clone().negate(),
      distal: frame.distal.clone(),
    },
    size: { width: shape.width, depth: shape.depth, height: shape.height },
  };
}

/** Colours one surface of a crown, or restores it when `surface` is null. */
export function paintSurface(model: ToothModel, surface: Surface | null) {
  const colors = model.crown.geometry.getAttribute("color") as THREE.BufferAttribute;
  const positions = model.crown.geometry.getAttribute("position") as THREE.BufferAttribute;
  const color = new THREE.Color();
  const chosen = new THREE.Color("#2fa89c");
  const root = model.centre.y - (model.directions.occlusal.y * model.size.height) / 2;
  for (let i = 0; i < model.surfaces.length; i++) {
    const rise = Math.abs(positions.getY(i) - root) / model.size.height;
    color.copy(NECK).lerp(ENAMEL, smooth(rise * 2));
    if (model.surfaces[i] === surface) color.copy(chosen);
    colors.setXYZ(i, color.r, color.g, color.b);
  }
  colors.needsUpdate = true;
}

/** The surface of the crown at a face that was picked. */
export function surfaceAtFace(model: ToothModel, face: { a: number; b: number; c: number }) {
  const found = [face.a, face.b, face.c].map((i) => model.surfaces[i]!);
  return found[1] === found[2] ? found[1]! : found[0]!;
}

const soft = (color: string, roughness = 0.65) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, side: THREE.DoubleSide });

/** A grid of points joined into a surface. */
function sheet(rows: THREE.Vector3[][], material: THREE.Material) {
  const across = rows[0]!.length;
  const index: number[] = [];
  for (let r = 0; r < rows.length - 1; r++)
    for (let c = 0; c < across - 1; c++) {
      const here = r * across + c;
      index.push(here, here + across, here + 1, here + 1, here + across, here + across + 1);
    }
  const geometry = new THREE.BufferGeometry().setFromPoints(rows.flat());
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}

const archLength = (arch: Arch) => SHAPES[arch].reduce((sum, shape) => sum + shape.width, 0);

/** Position and outward direction at a signed distance from the midline (negative = right). */
function archAt(arch: Arch, distance: number) {
  const mirror = distance < 0 ? -1 : 1;
  const at = alongArch(arch, Math.abs(distance));
  return {
    point: new THREE.Vector3(mirror * at.x, 0, at.z),
    out: new THREE.Vector3(-mirror * at.tz, 0, at.tx),
  };
}

/** Simplified gum ridge around the necks of one arch, rising a little between the teeth. */
export function buildGingiva(arch: Arch) {
  const biting = arch === "upper" ? -1 : 1;
  const length = archLength(arch) + 0.8;
  const rows: THREE.Vector3[][] = [];
  const edges: number[] = [0];
  for (const shape of SHAPES[arch]) edges.push(edges[edges.length - 1]! + shape.width);
  for (let i = 0; i <= 200; i++) {
    const distance = -length + (2 * length * i) / 200;
    const d = Math.abs(distance);
    let tooth = SHAPES[arch].findIndex((_, n) => d < edges[n + 1]!);
    if (tooth < 0) tooth = 7;
    const shape = SHAPES[arch][tooth]!;
    const between = Math.abs((d - edges[tooth]!) / shape.width - 0.5) * 2;
    const margin = 0.3 + 1.9 * clamp(between) ** 3;
    const half = shape.depth * 0.44 + 0.5;
    const { point, out } = archAt(arch, distance);
    const neck = -biting * (OPENING + shape.height);
    // Cross-section from the inner side, over the margin, to the outer side and underneath.
    rows.push(
      (
        [
          [-half - 1.6, -11],
          [-half - 1, -3],
          [-half + 0.1, margin - 0.5],
          [-half * 0.55, margin],
          [half * 0.55, margin],
          [half - 0.1, margin - 0.5],
          [half + 0.8, -3],
          [half + 0.6, -11],
          [-half - 1.6, -11],
        ] as const
      ).map(([across, rise]) =>
        point
          .clone()
          .addScaledVector(out, across)
          .setY(neck + biting * rise),
      ),
    );
  }
  return sheet(rows, soft("#d9828a"));
}

/** The vault of the palate, spanning the inside of the upper arch. */
export function buildPalate() {
  const length = archLength("upper") - 4;
  const rows = Array.from({ length: 41 }, (_, i) => {
    const distance = (length * i) / 40;
    const ridge = (side: number) => {
      const { point, out } = archAt("upper", side * Math.max(distance, 0.01));
      return point.addScaledVector(out, -5.5);
    };
    const right = ridge(-1);
    const left = ridge(1);
    return Array.from({ length: 25 }, (_, j) => {
      const t = j / 24;
      const dome = Math.sin(Math.PI * t) * Math.min(1, distance / 24);
      return right
        .clone()
        .lerp(left, t)
        .setY(OPENING + 12 + 9 * dome);
    });
  });
  return sheet(rows, soft("#d99a92"));
}

/** A resting tongue inside the lower arch, with a shallow middle groove. */
export function buildTongue() {
  const geometry = new THREE.SphereGeometry(1, 48, 32);
  const position = geometry.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const groove = y > 0 ? 1.1 * Math.exp(-(x * x) / 0.01) * (1 - Math.abs(z)) : 0;
    // Narrower towards the tip.
    position.setXYZ(i, x * 14.5 * (1 - 0.28 * clamp(z)), y * 5.5 - groove, z * 22);
  }
  geometry.computeVertexNormals();
  const tongue = new THREE.Mesh(geometry, soft("#c96f7a", 0.8));
  tongue.position.set(0, -OPENING - 9, -6);
  return tongue;
}

/** Every tooth and the soft tissues, ready to add to a scene. */
export function buildMouth() {
  const teeth = new Map(TEETH.map((tooth) => [tooth.fdi, buildTooth(tooth)]));
  return {
    teeth,
    gums: { upper: buildGingiva("upper"), lower: buildGingiva("lower") },
    palate: buildPalate(),
    tongue: buildTongue(),
  };
}
export type MouthModel = ReturnType<typeof buildMouth>;
