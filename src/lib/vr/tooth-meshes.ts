import * as THREE from "three";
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

/** The part of the root just below the neck, before it divides in two. */
function trunkGeometry(): THREE.BufferGeometry {
  const rings = 10;
  const positions: number[] = [];
  const index: number[] = [];
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const wide = bulge(0) * (0.995 - 0.2 * t);
    for (let a = 0; a < AROUND; a++) {
      const theta = (a / AROUND) * Math.PI * 2;
      const edge = outline(theta);
      // The lower edge dips between the two roots, where the root divides.
      const low = -0.75 + 0.25 * Math.cos(theta) ** 8 * -1 + 0.3 * Math.sin(theta) ** 4;
      positions.push(edge.x * wide, t * low, edge.z * wide);
    }
  }
  for (let r = 0; r < rings; r++)
    for (let a = 0; a < AROUND; a++) {
      const here = r * AROUND;
      const b = (a + 1) % AROUND;
      index.push(here + a, here + b, here + AROUND + a);
      index.push(here + b, here + AROUND + b, here + AROUND + a);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);

function pulpChamberGeometry() {
  const geometry = new THREE.SphereGeometry(1, 48, 32);
  const position = geometry.attributes["position"] as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) * 0.62;
    let y = 0.3 + position.getY(i) * 0.42;
    const z = position.getZ(i) * 0.46;
    // Pulp horns reach up under the cusps.
    if (position.getY(i) > 0)
      for (const cx of [-0.4, 0.4])
        for (const cz of [-0.28, 0.28])
          y += 0.34 * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / 0.025);
    position.setXYZ(i, x, y, z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

const material = (color: THREE.Color, vertexColors = false) =>
  new THREE.MeshStandardMaterial({
    color: vertexColors ? 0xffffff : color,
    vertexColors,
    roughness: 0.45,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

/** Four separate groups of real geometry, each of which can be hidden or highlighted. */
export function buildMolar() {
  const enamel = crownGeometry(() => 1, 0);
  const dentin = crownGeometry((s) => 0.995 - 0.19 * smooth(s / 0.35), ENAMEL_THICKNESS);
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
  add("enamel", enamel.geometry, material(COLORS.enamel, true));
  add("dentin", dentin.geometry, material(COLORS.dentin, true));
  add("pulp", pulpChamberGeometry(), material(COLORS.pulp));
  add("root", trunkGeometry(), material(COLORS.root));
  for (const side of [-1, 1]) {
    add(
      "root",
      taperedTube(
        [v(side * 0.56, -0.4), v(side * 0.76, -1.5), v(side * 0.66, -2.6), v(side * 0.52, -3)],
        (t) => [0.46 - 0.37 * t, 0.74 - 0.64 * t],
      ),
      material(COLORS.root),
    );
    add(
      "pulp",
      taperedTube(
        [v(side * 0.34, 0.2), v(side * 0.6, -0.6), v(side * 0.75, -1.6), v(side * 0.57, -2.85)],
        (t) => [0.12 - 0.095 * t, 0.16 - 0.135 * t],
      ),
      material(COLORS.canal),
    );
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
      colors.setXYZ(i, healthy.r, healthy.g, healthy.b);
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
  }
  showLesion(null);
  return { groups, showLesion };
}
