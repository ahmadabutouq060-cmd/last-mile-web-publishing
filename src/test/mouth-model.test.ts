// @vitest-environment node
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { OPENING, buildMouth, surfaceAtFace } from "@/lib/mouth/anatomy";
import { placeFinding, practiceSetup } from "@/lib/mouth/exercise";
import {
  aimMirror,
  directSight,
  mirrorNormal,
  mirrorSight,
  reflectRay,
  type MirrorPose,
} from "@/lib/mouth/mirror";
import { PRACTICE_TEETH, TEETH, searchTeeth, surfaceName, toothByFdi } from "@/lib/mouth/teeth";

const mouth = buildMouth();
const crowns = [...mouth.teeth.values()].map((t) => t.crown);
for (const crown of crowns) crown.updateMatrixWorld();

describe("FDI numbering", () => {
  it("has 32 permanent teeth numbered 11-18, 21-28, 31-38 and 41-48", () => {
    const expected = [1, 2, 3, 4].flatMap((q) => [1, 2, 3, 4, 5, 6, 7, 8].map((n) => q * 10 + n));
    expect(TEETH.map((t) => t.fdi)).toEqual(expected);
  });

  it("puts each quadrant on the patient's own side and jaw", () => {
    // +x is the patient's left, +y is up.
    for (const { tooth, centre } of mouth.teeth.values()) {
      expect(Math.sign(centre.x)).toBe(tooth.quadrant === 2 || tooth.quadrant === 3 ? 1 : -1);
      expect(Math.sign(centre.y)).toBe(tooth.quadrant <= 2 ? 1 : -1);
    }
  });

  it("orders teeth from the midline backwards, with surfaces facing the right way", () => {
    for (const q of [1, 2, 3, 4])
      for (let n = 2; n <= 8; n++) {
        const here = mouth.teeth.get(q * 10 + n)!;
        const before = mouth.teeth.get(q * 10 + n - 1)!;
        expect(here.centre.z).toBeLessThan(before.centre.z);
      }
    for (const { centre, directions, tooth } of mouth.teeth.values()) {
      // Cheek and lip surfaces face away from the middle of the mouth.
      const inside = new THREE.Vector3(0, centre.y, -25);
      expect(directions.facial.dot(centre.clone().sub(inside))).toBeGreaterThan(0);
      expect(directions.occlusal.y).toBe(tooth.arch === "upper" ? -1 : 1);
    }
  });

  it("finds teeth by number or by name in either language", () => {
    expect(searchTeeth("46").map((t) => t.fdi)).toEqual([46]);
    expect(searchTeeth("٤٦").map((t) => t.fdi)).toEqual([46]);
    expect(searchTeeth("upper right first molar").map((t) => t.fdi)).toEqual([16]);
    expect(searchTeeth("canine").map((t) => t.fdi)).toEqual([13, 23, 33, 43]);
    expect(searchTeeth("الناب").map((t) => t.fdi)).toEqual([13, 23, 33, 43]);
    expect(searchTeeth("  ")).toEqual([]);
    expect(surfaceName(toothByFdi(16), "lingual")[0]).toBe("Palatal");
    expect(surfaceName(toothByFdi(46), "lingual")[0]).toBe("Lingual");
    expect(surfaceName(toothByFdi(11), "facial")[0]).toBe("Labial");
  });
});

describe("tooth shapes", () => {
  const vertices = (fdi: number) =>
    Array.from(mouth.teeth.get(fdi)!.crown.geometry.getAttribute("position").array as Float32Array);

  it("gives different classes and upper and lower molars their own geometry", () => {
    // Compared about each tooth's own middle and size, so that moving or scaling cannot pass.
    const outline = (fdi: number) => {
      const { crown, directions, centre, size } = mouth.teeth.get(fdi)!;
      const position = crown.geometry.getAttribute("position");
      return Array.from({ length: position.count }, (_, i) => {
        const p = new THREE.Vector3().fromBufferAttribute(position, i).sub(centre);
        return [
          p.dot(directions.distal) / size.width,
          p.dot(directions.facial) / size.depth,
          p.dot(directions.occlusal) / size.height,
        ];
      });
    };
    const difference = (a: number, b: number) => {
      const other = outline(b);
      return Math.max(
        ...outline(a).map((p, i) => Math.hypot(...p.map((v, k) => v - other[i]![k]!))),
      );
    };
    for (const [a, b] of [
      [11, 13],
      [13, 14],
      [14, 16],
      [16, 46],
      [46, 47],
      [44, 45],
    ] as const)
      expect(difference(a, b), `${a} and ${b}`).toBeGreaterThan(0.12);
    expect(vertices(16)).not.toEqual(vertices(26));
  });

  it("tells the surfaces of a crown apart where it is picked", () => {
    const tooth = mouth.teeth.get(36)!;
    for (const surface of ["occlusal", "facial", "lingual"] as const) {
      const out = tooth.directions[surface];
      const from = tooth.centre.clone().addScaledVector(out, 30);
      const hit = new THREE.Raycaster(from, out.clone().negate()).intersectObject(tooth.crown)[0]!;
      expect(surfaceAtFace(tooth, hit.face!)).toBe(surface);
    }
  });
});

describe("mouth mirror", () => {
  it.each(PRACTICE_TEETH)("shows the hidden side of tooth %i only at a suitable angle", (fdi) => {
    const finding = placeFinding(mouth, fdi, 0);
    const { eye, start } = practiceSetup(mouth, fdi);
    const jaw = toothByFdi(fdi).arch;
    // As on screen during practice: the other jaw is out of the way.
    const blockers = [...mouth.teeth.values()]
      .filter((t) => t.tooth.arch === jaw)
      .map((t) => t.crown)
      .concat(mouth.gums[jaw]);
    const sight = (pose: MirrorPose) =>
      mirrorSight(eye, pose, finding.point, finding.normal, blockers);

    expect(directSight(eye, finding.point, finding.normal, blockers)).toBe(false);
    expect(sight(start)).not.toBe("seen");
    const aimed = aimMirror(eye, finding.point, new THREE.Vector3(...start.position));
    expect(sight(aimed)).toBe("seen");
    expect(sight({ ...aimed, yaw: aimed.yaw + 0.6 })).not.toBe("seen");
    expect(sight({ ...aimed, pitch: aimed.pitch + 0.6 })).not.toBe("seen");
    // Turned round, the eye is behind the glass.
    expect(sight({ ...aimed, yaw: aimed.yaw + Math.PI, pitch: -aimed.pitch })).toBe(
      "behind-mirror",
    );
  });

  it.each(PRACTICE_TEETH)("follows the law of reflection on tooth %i", (fdi) => {
    const finding = placeFinding(mouth, fdi, 1);
    const { eye, start } = practiceSetup(mouth, fdi);
    const pose = aimMirror(eye, finding.point, new THREE.Vector3(...start.position));
    const towards = new THREE.Vector3(...pose.position).sub(eye).normalize();
    const reflected = reflectRay(new THREE.Ray(eye, towards), pose, [])!;
    // Looking at the middle of the glass, the line of sight carries on to the aimed point.
    expect(reflected.distanceToPoint(finding.point)).toBeLessThan(0.01);
    const normal = mirrorNormal(pose);
    expect(reflected.direction.dot(normal)).toBeCloseTo(-towards.dot(normal), 6);
  });

  it("shows different tooth surfaces as the angle changes", () => {
    const { eye, start } = practiceSetup(mouth, 46);
    const tooth = mouth.teeth.get(46)!;
    const position = new THREE.Vector3(...start.position);
    const lower = [...mouth.teeth.values()].filter((t) => t.tooth.arch === "lower");
    const seen = (target: THREE.Vector3) => {
      const pose = aimMirror(eye, target, position);
      const towards = position.clone().sub(eye).normalize();
      const reflected = reflectRay(new THREE.Ray(eye, towards), pose, [])!;
      const hit = new THREE.Raycaster(reflected.origin, reflected.direction).intersectObjects(
        lower.map((t) => t.crown),
        false,
      )[0];
      return hit && `${hit.object.userData["fdi"]}`;
    };
    const lingual = (fdi: number) => {
      const t = mouth.teeth.get(fdi)!;
      return t.centre.clone().addScaledVector(t.directions.lingual, t.size.depth * 0.45);
    };
    expect(seen(lingual(46))).toBe("46");
    expect(seen(lingual(47))).toBe("47");
    expect(tooth.centre.y).toBeLessThan(-OPENING);
  });
});
