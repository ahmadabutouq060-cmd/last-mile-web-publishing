import * as THREE from "three";
import { crownSections, toGeometry, type Point } from "./tooth-section";
import {
  ENAMEL_THICKNESS,
  bulge,
  lesionDepth,
  occlusalHeight,
  outline,
  type LesionField,
} from "./tooth-math";

export type Structure = "enamel" | "dentin" | "pulp" | "root";
export const STRUCTURES: readonly Structure[] = ["enamel", "dentin", "pulp", "root"];

const COLORS = {
  enamel: new THREE.Color("#f4f0e4"),
  dentin: new THREE.Color("#e3c27a"),
  pulp: new THREE.Color("#c9484f"),
  root: new THREE.Color("#d9b98a"),
  canal: new THREE.Color("#c9484f"),
  enamelNeck: new THREE.Color("#e8dcbb"),
  caries: new THREE.Color("#6b4320"),
  deepCaries: new THREE.Color("#32200f"),
};

const AROUND = 128;
const SIDE = 20;
const TOP = 48;

const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/**
 * One crown surface as a closed-topped shell: rows up the side, then rings in across the top.
 * `inset` shrinks it sideways and `drop` lowers its top, which makes the dentine sit inside.
 */
function crownGeometry(inset: (s: number) => number, drop: number) {
  const positions: number[] = [];
  const index: number[] = [];
  const top: number[] = [];
  const rows = SIDE + TOP;
  for (let row = 0; row < rows; row++)
    for (let a = 0; a < AROUND; a++) {
      const edge = outline((a / AROUND) * Math.PI * 2);
      if (row <= SIDE) {
        const s = row / SIDE;
        const wide = bulge(s) * inset(s);
        const rim = bulge(1) * inset(1);
        const height = occlusalHeight(edge.x * rim, edge.z * rim) - drop;
        positions.push(edge.x * wide, s * height, edge.z * wide);
      } else {
        const wide = bulge(1) * inset(1) * (1 - (row - SIDE) / TOP);
        const x = edge.x * wide;
        const z = edge.z * wide;
        positions.push(x, occlusalHeight(x, z) - drop, z);
      }
      if (row >= SIDE) top.push(row * AROUND + a);
    }
  const centre = rows * AROUND;
  positions.push(0, occlusalHeight(0, 0) - drop, 0);
  top.push(centre);
  for (let row = 0; row < rows - 1; row++)
    for (let a = 0; a < AROUND; a++) {
      const b = (a + 1) % AROUND;
      const here = row * AROUND;
      const next = here + AROUND;
      index.push(here + a, next + a, here + b, here + b, next + a, next + b);
    }
  for (let a = 0; a < AROUND; a++)
    index.push((rows - 1) * AROUND + a, centre, (rows - 1) * AROUND + ((a + 1) % AROUND));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute(
    "color",
    new THREE.Float32BufferAttribute(new Float32Array(positions.length), 3),
  );
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return { geometry, top, base: Float32Array.from(positions) };
}

/** A tapered tube along a curve with an oval cross-section, closed at the tip. */
function taperedTube(
  points: THREE.Vector3[],
  radiusAt: (t: number) => [number, number],
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const rings = 32;
  const around = 32;
  const positions: number[] = [];
  const index: number[] = [];
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const p = curve.getPoint(t);
    const [rx, rz] = radiusAt(t);
    for (let a = 0; a < around; a++) {
      const angle = (a / around) * Math.PI * 2;
      positions.push(p.x + Math.cos(angle) * rx, p.y, p.z + Math.sin(angle) * rz);
    }
  }
  const end = curve.getPoint(1);
  positions.push(end.x, end.y - radiusAt(1)[0], end.z);
  for (let r = 0; r < rings; r++)
    for (let a = 0; a < around; a++) {
      const here = r * around;
      const b = (a + 1) % around;
      index.push(here + a, here + b, here + around + a);
      index.push(here + b, here + around + b, here + around + a);
    }
  for (let a = 0; a < around; a++)
    index.push(rings * around + a, rings * around + ((a + 1) % around), (rings + 1) * around);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Where the single trunk below the neck divides into two roots. */
const FURCATION = -0.55;
const trunkWide = (t: number) => bulge(0) * (0.995 - 0.1 * t);

/** Joins rings of equal length into a tube. */
function loft(rings: THREE.Vector3[][], tip?: THREE.Vector3): THREE.BufferGeometry {
  const around = rings[0]!.length;
  const positions = rings.flat().flatMap((p) => [p.x, p.y, p.z]);
  const index: number[] = [];
  for (let r = 0; r < rings.length - 1; r++)
    for (let a = 0; a < around; a++) {
      const here = r * around;
      const b = (a + 1) % around;
      index.push(here + a, here + b, here + around + a);
      index.push(here + b, here + around + b, here + around + a);
    }
  if (tip) {
    const last = (rings.length - 1) * around;
    for (let a = 0; a < around; a++)
      index.push(last + a, last + ((a + 1) % around), rings.length * around);
    positions.push(tip.x, tip.y, tip.z);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function trunkGeometry(): THREE.BufferGeometry {
  return loft(
    Array.from({ length: 9 }, (_, r) =>
      Array.from({ length: AROUND }, (_, a) => {
        const edge = outline((a / AROUND) * Math.PI * 2);
        const wide = trunkWide(r / 8);
        return new THREE.Vector3(edge.x * wide, (r / 8) * FURCATION, edge.z * wide);
      }),
    ),
  );
}

/**
 * One root. Its first ring is exactly half of the trunk's lower edge, so there is no seam, and it
 * rounds into an oval that tapers to the tip.
 */
function rootShape(side: -1 | 1) {
  const long = side < 0;
  const curve = new THREE.CatmullRomCurve3(
    [
      [0.52, FURCATION],
      [0.74, -1.4],
      [0.76, long ? -2.35 : -2.2],
      [0.58, long ? -3.1 : -2.85],
    ].map(([x, y]) => v(side * x!, y!)),
  );
  const wide = trunkWide(1);
  const inTrunk = (x: number, z: number) =>
    side * x >= 0 && Math.abs(x / (1.3 * wide)) ** 3 + Math.abs(z / (1.1 * wide)) ** 3 <= 1;
  const rings = 32;
  const around = 64;
  const shape = Array.from({ length: rings + 1 }, (_, r) => {
    const t = r / rings;
    const centre = curve.getPoint(t);
    const round = smooth(t / 0.4);
    return Array.from({ length: around }, (_, a) => {
      const angle = (a / around) * Math.PI * 2;
      // Find the trunk's edge along this direction from the middle of the half.
      let near = 0;
      let far = 2;
      for (let step = 0; step < 24; step++) {
        const middle = (near + far) / 2;
        if (inTrunk(side * 0.52 + Math.cos(angle) * middle, Math.sin(angle) * middle))
          near = middle;
        else far = middle;
      }
      const start = v(side * 0.52 + Math.cos(angle) * near, FURCATION, Math.sin(angle) * near);
      const oval = v(
        centre.x + Math.cos(angle) * (0.42 - 0.34 * t),
        centre.y,
        Math.sin(angle) * (0.74 - 0.62 * t),
      );
      const point = start.lerp(oval, round);
      point.y = centre.y;
      return point;
    });
  });
  const end = curve.getPoint(1);
  return { rings: shape, tip: v(end.x, end.y - 0.09) };
}

/** The trunk and both roots where the cutaway plane passes through them. */
function rootSection(): Point[] {
  const flat = (p: THREE.Vector3): Point => [p.x, p.y];
  const edge = (side: -1 | 1) => {
    const { rings, tip } = rootShape(side);
    const half = rings[0]!.length / 2;
    const outer = rings.map((ring) => flat(ring[side < 0 ? half : 0]!));
    const inner = rings.map((ring) => flat(ring[side < 0 ? 0 : half]!));
    return { outer, inner, tip: flat(tip) };
  };
  const left = edge(-1);
  const right = edge(1);
  const x = (t: number) => 1.3 * trunkWide(t);
  return [
    [-x(0), 0],
    ...left.outer,
    left.tip,
    ...[...left.inner].reverse(),
    ...right.inner.slice(1),
    right.tip,
    ...[...right.outer].reverse(),
    [x(0), 0],
  ];
}

const v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);

/** A point of the pulp chamber, from a point of the unit sphere. */
function chamberPoint(ux: number, uy: number, uz: number) {
  const x = ux * 0.62;
  let y = 0.3 + uy * 0.42;
  const z = uz * 0.46;
  // Pulp horns reach up under the cusps.
  if (uy > 0)
    for (const cx of [-0.4, 0.4])
      for (const cz of [-0.28, 0.28])
        y += 0.34 * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / 0.025);
  return v(x, y, z);
}

function pulpChamberGeometry() {
  const geometry = new THREE.SphereGeometry(1, 48, 32);
  const position = geometry.attributes["position"] as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    const p = chamberPoint(position.getX(i), position.getY(i), position.getZ(i));
    position.setXYZ(i, p.x, p.y, p.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

const canalPath = (side: -1 | 1) => [
  v(side * 0.34, 0.2),
  v(side * 0.54, -0.55),
  v(side * 0.74, -1.4),
  v(side * 0.76, side < 0 ? -2.35 : -2.2),
  v(side * 0.6, side < 0 ? -2.98 : -2.74),
];
const canalRadius = (t: number): [number, number] => [0.12 - 0.095 * t, 0.16 - 0.135 * t];

function pulpSections(): Point[][] {
  const chamber = Array.from({ length: 160 }, (_, i): Point => {
    const angle = (i / 160) * Math.PI * 2;
    const p = chamberPoint(Math.cos(angle), Math.sin(angle), 0);
    return [p.x, p.y];
  });
  const canals = ([-1, 1] as const).map((side) => {
    const curve = new THREE.CatmullRomCurve3(canalPath(side));
    const ts = Array.from({ length: 33 }, (_, i) => i / 32);
    const edge = (sign: number) =>
      ts.map((t): Point => {
        const p = curve.getPoint(t);
        return [p.x + sign * canalRadius(t)[0], p.y];
      });
    return [...edge(-1), ...edge(1).reverse()];
  });
  return [chamber, ...canals];
}

const material = (color: THREE.Color, roughness: number, vertexColors = false) =>
  new THREE.MeshPhysicalMaterial({
    color: vertexColors ? 0xffffff : color,
    vertexColors,
    roughness,
    metalness: 0,
    // Enamel is glossy; the other tissues are not.
    clearcoat: roughness < 0.3 ? 0.6 : 0,
    clearcoatRoughness: 0.25,
    side: THREE.DoubleSide,
  });

const enamelWall = () => 1;
const dentinWall = (h: number) => 0.995 - 0.19 * smooth(h / 0.35);

/** Four separate groups of real geometry, each of which can be hidden or highlighted. */
export function buildMolar() {
  const enamel = crownGeometry(enamelWall, 0);
  const dentin = crownGeometry(dentinWall, ENAMEL_THICKNESS);
  const groups = {} as Record<Structure, THREE.Group>;
  for (const name of STRUCTURES) {
    groups[name] = new THREE.Group();
    groups[name].name = name;
  }
  const add = (name: Structure, geometry: THREE.BufferGeometry, mat: THREE.Material) => {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.userData["structure"] = name;
    groups[name].add(mesh);
    return mesh;
  };
  add("enamel", enamel.geometry, material(COLORS.enamel, 0.22, true));
  add("dentin", dentin.geometry, material(COLORS.dentin, 0.6, true));
  add("pulp", pulpChamberGeometry(), material(COLORS.pulp, 0.45));
  add("root", trunkGeometry(), material(COLORS.root, 0.7));
  for (const side of [-1, 1] as const) {
    const { rings, tip } = rootShape(side);
    add("root", loft(rings, tip), material(COLORS.root, 0.7));
    add("pulp", taperedTube(canalPath(side), canalRadius), material(COLORS.canal, 0.45));
  }

  // Flat faces shown only in the cutaway, where the shells would otherwise look hollow.
  const cap = (name: Structure, color: THREE.Color, geometry = new THREE.BufferGeometry()) => {
    const mesh = add(name, geometry, material(color, 0.8));
    mesh.userData["cap"] = true;
    mesh.visible = false;
    return mesh;
  };
  const enamelCap = cap("enamel", COLORS.enamel);
  const dentinCap = cap("dentin", COLORS.dentin);
  const enamelCaries = cap("enamel", COLORS.caries);
  const dentinCaries = cap("dentin", COLORS.deepCaries);
  cap("root", COLORS.root, toGeometry([rootSection()], 0));
  cap("pulp", COLORS.pulp, toGeometry(pulpSections(), 0.006));

  function redrawSections(field: LesionField | null) {
    const shapes = crownSections(
      (h) => 1.3 * bulge(h) * enamelWall(),
      (h) => 1.3 * bulge(h) * dentinWall(h),
      field,
    );
    for (const [mesh, outlines, z] of [
      [enamelCap, shapes.enamel, 0],
      [dentinCap, shapes.dentin, 0],
      [enamelCaries, shapes.enamelCaries, 0.009],
      [dentinCaries, shapes.dentinCaries, 0.009],
    ] as const) {
      mesh.geometry.dispose();
      mesh.geometry = outlines.length ? toGeometry(outlines, z) : new THREE.BufferGeometry();
    }
  }

  const color = new THREE.Color();
  function paint(
    crown: ReturnType<typeof crownGeometry>,
    healthy: THREE.Color,
    field: LesionField | null,
    isDentin: boolean,
  ) {
    const position = crown.geometry.attributes["position"] as THREE.BufferAttribute;
    const colors = crown.geometry.attributes["color"] as THREE.BufferAttribute;
    for (let i = 0; i < position.count; i++) {
      // Enamel is a little warmer towards the neck of the tooth.
      if (isDentin) color.copy(healthy);
      else color.copy(COLORS.enamelNeck).lerp(healthy, smooth(crown.base[i * 3 + 1]! / 1.1));
      colors.setXYZ(i, color.r, color.g, color.b);
    }
    for (const i of crown.top) {
      const x = crown.base[i * 3]!;
      const y = crown.base[i * 3 + 1]!;
      const z = crown.base[i * 3 + 2]!;
      const carious = field ? lesionDepth(x, z) : 0;
      const removed = field ? field.removedAt(x, z) : 0;
      // Dentine stays just under whatever enamel surface is left above it.
      const lowered = isDentin ? Math.min(y, occlusalHeight(x, z) - removed - 0.015) : y - removed;
      position.setY(i, lowered);
      const reachesHere = isDentin ? carious > ENAMEL_THICKNESS : carious > 0;
      if (reachesHere && field!.remainingAt(x, z) > 0.012) {
        color.copy(COLORS.caries).lerp(COLORS.deepCaries, Math.min(1, carious / 0.55));
        colors.setXYZ(i, color.r, color.g, color.b);
      } else if (!isDentin && removed > ENAMEL_THICKNESS) {
        colors.setXYZ(i, COLORS.dentin.r, COLORS.dentin.g, COLORS.dentin.b);
      } else if (removed > 0.01) {
        color.copy(healthy).multiplyScalar(0.72);
        colors.setXYZ(i, color.r, color.g, color.b);
      }
    }
    position.needsUpdate = true;
    colors.needsUpdate = true;
    crown.geometry.computeVertexNormals();
    crown.geometry.computeBoundingSphere();
  }

  /** Redraws the crown. Pass null for a healthy tooth, or the exercise's field. */
  function showLesion(field: LesionField | null) {
    paint(enamel, COLORS.enamel, field, false);
    paint(dentin, COLORS.dentin, field, true);
    redrawSections(field);
  }
  showLesion(null);
  return { groups, showLesion };
}
