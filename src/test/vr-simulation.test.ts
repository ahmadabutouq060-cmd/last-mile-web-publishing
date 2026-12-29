// @vitest-environment node
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  ENAMEL_THICKNESS,
  LESION,
  LesionField,
  lesionDepth,
  type Instrument,
} from "@/lib/vr/tooth-math";
import { STRUCTURES, buildMolar } from "@/lib/vr/tooth-meshes";

/** Sweeps one instrument over the whole lesion a number of times. */
function sweep(field: LesionField, instrument: Instrument, times: number) {
  for (let n = 0; n < times; n++)
    for (let x = -0.5; x <= 0.5; x += 0.08)
      for (let z = -0.5; z <= 0.5; z += 0.08) field.apply(LESION.x + x, LESION.z + z, instrument);
}
const meshes = (molar: ReturnType<typeof buildMolar>, name: (typeof STRUCTURES)[number]) =>
  molar.groups[name].children as THREE.Mesh[];
const positions = (mesh: THREE.Mesh) =>
  Array.from(mesh.geometry.getAttribute("position").array as Float32Array);
const lowest = (molar: ReturnType<typeof buildMolar>, name: "enamel" | "dentin") => {
  const ray = new THREE.Raycaster(
    new THREE.Vector3(LESION.x, 5, LESION.z),
    new THREE.Vector3(0, -1, 0),
  );
  return ray.intersectObjects(meshes(molar, name))[0]!.point.y;
};

describe("molar model", () => {
  it("is made of separate geometry for enamel, dentin, pulp and root", () => {
    const molar = buildMolar();
    // The flat cutaway faces are checked separately.
    const geometries = STRUCTURES.flatMap((name) =>
      meshes(molar, name)
        .filter((m) => !m.userData["cap"])
        .map((m) => m.geometry),
    );
    expect(new Set(geometries).size).toBe(geometries.length);
    for (const name of STRUCTURES) expect(meshes(molar, name).length).toBeGreaterThan(0);
    for (const geometry of geometries)
      expect(
        Array.from(geometry.getAttribute("position").array).every((n) => Number.isFinite(n)),
      ).toBe(true);
  });

  it("nests dentin inside enamel and pulp inside dentin along the biting direction", () => {
    const molar = buildMolar();
    const pulpTop = new THREE.Box3().setFromObject(molar.groups.pulp).max.y;
    expect(lowest(molar, "enamel") - lowest(molar, "dentin")).toBeCloseTo(ENAMEL_THICKNESS, 1);
    expect(pulpTop).toBeLessThan(lowest(molar, "dentin"));
  });
});

describe("cutaway", () => {
  const caps = (molar: ReturnType<typeof buildMolar>, name: (typeof STRUCTURES)[number]) =>
    meshes(molar, name).filter((m) => m.userData["cap"]);
  const vertices = (mesh: THREE.Mesh) => mesh.geometry.getAttribute("position")?.count ?? 0;

  it("gives every structure a cut face that stays hidden until asked for", () => {
    const molar = buildMolar();
    for (const name of STRUCTURES) {
      expect(caps(molar, name).some((m) => vertices(m) > 0)).toBe(true);
      expect(caps(molar, name).every((m) => !m.visible)).toBe(true);
    }
  });

  it("shows the lesion on the cut face until it has been removed", () => {
    const molar = buildMolar();
    const field = new LesionField();
    const carious = () => vertices(caps(molar, "enamel")[1]!) + vertices(caps(molar, "dentin")[1]!);
    expect(carious()).toBe(0);
    molar.showLesion(field);
    expect(carious()).toBeGreaterThan(0);
    sweep(field, "bur", 12);
    molar.showLesion(field);
    expect(carious()).toBe(0);
  });
});

describe("caries removal", () => {
  it("removes nothing with looking instruments or on healthy tissue", () => {
    const field = new LesionField();
    expect(field.apply(LESION.x, LESION.z, "mirror")).toBe("no-effect");
    expect(field.apply(LESION.x, LESION.z, "explorer")).toBe("no-effect");
    expect(field.apply(-0.8, -0.8, "bur")).toBe("healthy");
    expect(field.progress()).toBe(0);
  });

  it("needs the bur to open enamel before the excavator works", () => {
    const field = new LesionField();
    expect(field.apply(LESION.x, LESION.z, "excavator")).toBe("enamel");
    expect(field.progress()).toBe(0);
    for (let i = 0; i < 4; i++) field.apply(LESION.x, LESION.z, "bur");
    expect(field.removedAt(LESION.x, LESION.z)).toBeGreaterThan(ENAMEL_THICKNESS);
    expect(field.apply(LESION.x, LESION.z, "excavator")).toBe("removed");
  });

  it("never cuts past the lesion, finishes at 100% and resets", () => {
    const field = new LesionField();
    sweep(field, "bur", 12);
    expect(field.progress()).toBe(1);
    expect(field.removed).toEqual(field.carious);
    expect(field.remainingAt(LESION.x + 0.3, LESION.z + 0.1)).toBe(0);
    expect(lesionDepth(LESION.x + 0.7, LESION.z)).toBe(0);
    field.reset();
    expect(field.progress()).toBe(0);
  });

  it("changes the enamel and dentin geometry and colours, and restores them on reset", () => {
    const molar = buildMolar();
    const field = new LesionField();
    const surface = meshes(molar, "enamel")[0]!;
    molar.showLesion(field);
    const before = positions(surface);
    const heights = [lowest(molar, "enamel"), lowest(molar, "dentin")];
    const colours = Array.from(surface.geometry.getAttribute("color").array);
    sweep(field, "bur", 12);
    molar.showLesion(field);
    expect(heights[0]! - lowest(molar, "enamel")).toBeGreaterThan(0.45);
    expect(heights[1]! - lowest(molar, "dentin")).toBeGreaterThan(0.15);
    const after = Array.from(surface.geometry.getAttribute("color").array);
    expect(after).not.toEqual(colours);
    // No stain is left behind: every channel is at least as light as healthy dentin's darkest.
    const darkest = (list: ArrayLike<number>) => Math.min(...Array.from(list));
    expect(darkest(after)).toBeGreaterThan(darkest(colours) * 2);
    field.reset();
    molar.showLesion(field);
    expect(positions(surface)).toEqual(before);
  });
});
