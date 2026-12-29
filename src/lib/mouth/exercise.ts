import * as THREE from "three";
import type { MouthModel } from "./anatomy";
import { OPENING } from "./anatomy";
import type { MirrorPose } from "./mirror";
import type { PracticeTooth } from "./teeth";

/** How many different places the mark can be in; a retry moves to the next one. */
export const FINDING_PLACES = 3;

/**
 * A simulated dark mark on the tongue side (palatal or lingual), found by casting at the real
 * crown so that it always lies on the surface.
 */
export function placeFinding(model: MouthModel, fdi: PracticeTooth, place: number) {
  const tooth = model.teeth.get(fdi)!;
  const { centre, directions, size } = tooth;
  const along = [0, -0.22, 0.22][place % FINDING_PLACES]!;
  const rise = [-0.05, 0.1, 0.02][place % FINDING_PLACES]!;
  const aim = centre
    .clone()
    .addScaledVector(directions.distal, along * size.width)
    .addScaledVector(directions.occlusal, rise * size.height);
  const from = aim.clone().addScaledVector(directions.lingual, size.depth * 2);
  const hit = new THREE.Raycaster(from, directions.facial.clone().normalize()).intersectObject(
    tooth.crown,
    false,
  )[0]!;
  const normal = hit.face!.normal.clone().normalize();
  if (normal.dot(directions.lingual) < 0) normal.negate();
  return { fdi, surface: "lingual" as const, point: hit.point.clone(), normal };
}
export type Finding = ReturnType<typeof placeFinding>;

/**
 * Where the student looks from and where the mirror starts, adapted to the tooth: from the cheek
 * side, below the upper teeth and above the lower ones. The starting angle deliberately shows
 * nothing useful yet.
 */
export function practiceSetup(model: MouthModel, fdi: PracticeTooth) {
  const tooth = model.teeth.get(fdi)!;
  const { centre, directions } = tooth;
  const eye = centre
    .clone()
    .addScaledVector(directions.facial, 34)
    .addScaledVector(directions.occlusal, 30)
    .add(new THREE.Vector3(0, 0, 34));
  const spot = centre
    .clone()
    .addScaledVector(directions.lingual, 12)
    .addScaledVector(directions.occlusal, 8);
  const facing = directions.facial
    .clone()
    .add(new THREE.Vector3(0, 0, 1))
    .normalize();
  const start: MirrorPose = {
    position: [spot.x, spot.y, spot.z],
    yaw: Math.atan2(facing.x, facing.z),
    pitch: 0,
  };
  const target = centre.clone().setY(Math.sign(centre.y) * (OPENING + 1));
  return { eye, target, start };
}
