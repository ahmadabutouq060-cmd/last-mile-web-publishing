import * as THREE from "three";
import { ENAMEL_THICKNESS, lesionDepth, occlusalHeight, type LesionField } from "./tooth-math";

/** Flat outlines of the molar where the cutaway plane (z = 0) passes through it. */
export type Point = readonly [x: number, y: number];

/** The crown's biting surface across the cut, after anything the exercise has removed. */
const surface = (x: number, field: LesionField | null) =>
  occlusalHeight(x, 0) - (field?.removedAt(x, 0) ?? 0);

const dentinSurface = (x: number, field: LesionField | null) =>
  Math.min(occlusalHeight(x, 0) - ENAMEL_THICKNESS, surface(x, field) - 0.015);

/** One crown shell's outline: up the left wall, across the top and down the right wall. */
function crownProfile(
  wall: (s: number) => number,
  height: (x: number) => number,
  corner: number,
): Point[] {
  const left: Point[] = [];
  for (let i = 0; i < 20; i++) left.push([-wall(i / 20), (i / 20) * corner]);
  const rim = wall(1);
  const top: Point[] = [];
  for (let i = 0; i <= 96; i++) {
    const x = -rim + (2 * rim * i) / 96;
    top.push([x, height(x)]);
  }
  return [...left, ...top, ...left.map(([x, y]): Point => [-x, y]).reverse()];
}

/** The hard tissue between the carious front and what is left of the surface, within one band. */
function cariesShapes(
  field: LesionField,
  floor: (x: number) => number,
  ceiling: number,
): Point[][] {
  const shapes: Point[][] = [];
  let top: Point[] = [];
  let bottom: Point[] = [];
  const close = () => {
    if (top.length > 1) shapes.push([...top, ...bottom.reverse()]);
    top = [];
    bottom = [];
  };
  for (let x = -0.4; x <= 1; x += 0.01) {
    const high = Math.min(surface(x, field), occlusalHeight(x, 0) - ceiling);
    const low = Math.max(occlusalHeight(x, 0) - lesionDepth(x, 0), floor(x));
    if (lesionDepth(x, 0) > 0 && field.remainingAt(x, 0) > 0.012 && high - low > 0.005) {
      top.push([x, high]);
      bottom.push([x, low]);
    } else close();
  }
  close();
  return shapes;
}

export function crownSections(
  enamelWall: (s: number) => number,
  dentinWall: (s: number) => number,
  field: LesionField | null,
) {
  const corner = (wall: (s: number) => number, drop: number) => {
    // Matches the 3D shell, whose wall height is taken at the matching corner of the top.
    const x = wall(1);
    return occlusalHeight(x, 0) - drop;
  };
  const outer = crownProfile(enamelWall, (x) => surface(x, field), corner(enamelWall, 0));
  const inner = crownProfile(
    dentinWall,
    (x) => dentinSurface(x, field),
    corner(dentinWall, ENAMEL_THICKNESS),
  );
  return {
    enamel: [[...outer, ...[...inner].reverse()]],
    dentin: [inner],
    enamelCaries: field
      ? cariesShapes(field, (x) => occlusalHeight(x, 0) - ENAMEL_THICKNESS, 0)
      : [],
    dentinCaries: field ? cariesShapes(field, () => 0, ENAMEL_THICKNESS) : [],
  };
}

export function toGeometry(shapes: Point[][], z: number): THREE.BufferGeometry {
  const geometry = new THREE.ShapeGeometry(
    shapes.map((points) => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)))),
  );
  geometry.translate(0, 0, z);
  return geometry;
}
