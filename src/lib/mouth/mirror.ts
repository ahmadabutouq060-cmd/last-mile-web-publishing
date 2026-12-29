import * as THREE from "three";

/**
 * Plane-mirror geometry. The picture in the 3D view is a real reflection; these functions answer
 * the same question in numbers: what can this eye see by way of this mirror?
 */
export const MIRROR_RADIUS = 6;

export type MirrorPose = {
  position: [number, number, number];
  /** Radians. Yaw turns about the vertical axis; pitch tips the face up or down. */
  yaw: number;
  pitch: number;
};

export const mirrorNormal = ({ yaw, pitch }: Pick<MirrorPose, "yaw" | "pitch">) =>
  new THREE.Vector3(
    Math.cos(pitch) * Math.sin(yaw),
    Math.sin(pitch),
    Math.cos(pitch) * Math.cos(yaw),
  );

/** The pose at `position` that shows `target` to `eye`: the face bisects the two directions. */
export function aimMirror(
  eye: THREE.Vector3,
  target: THREE.Vector3,
  position: THREE.Vector3,
): MirrorPose {
  const normal = eye
    .clone()
    .sub(position)
    .normalize()
    .add(target.clone().sub(position).normalize())
    .normalize();
  return {
    position: [position.x, position.y, position.z],
    yaw: Math.atan2(normal.x, normal.z),
    pitch: Math.asin(THREE.MathUtils.clamp(normal.y, -1, 1)),
  };
}

const EDGE = 0.05;
const ray = new THREE.Raycaster();

function firstHit(from: THREE.Vector3, to: THREE.Vector3, blockers: THREE.Object3D[]) {
  const direction = to.clone().sub(from);
  const distance = direction.length();
  ray.set(from, direction.normalize());
  ray.near = EDGE;
  ray.far = distance;
  const hit = ray.intersectObjects(blockers, false)[0];
  return hit ? { distance: hit.distance, total: distance } : null;
}

/** How close to the target a ray must get for the target itself, not something else, to be seen. */
const REACHED = 0.7;
const blocked = (hit: ReturnType<typeof firstHit>) =>
  hit !== null && hit.distance < hit.total - REACHED;

export type Sight = "seen" | "behind-mirror" | "faces-away" | "outside-mirror" | "blocked";

/** Whether the eye sees a surface point directly. */
export function directSight(
  eye: THREE.Vector3,
  target: THREE.Vector3,
  surfaceNormal: THREE.Vector3,
  blockers: THREE.Object3D[],
): boolean {
  if (surfaceNormal.dot(eye.clone().sub(target)) <= 0) return false;
  return !blocked(firstHit(eye, target, blockers));
}

/** Whether the eye sees a surface point in the mirror, and if not, the first thing in the way. */
export function mirrorSight(
  eye: THREE.Vector3,
  pose: MirrorPose,
  target: THREE.Vector3,
  surfaceNormal: THREE.Vector3,
  blockers: THREE.Object3D[],
): Sight {
  const centre = new THREE.Vector3(...pose.position);
  const normal = mirrorNormal(pose);
  const eyeHeight = normal.dot(eye.clone().sub(centre));
  const targetHeight = normal.dot(target.clone().sub(centre));
  if (eyeHeight <= 0 || targetHeight <= 0) return "behind-mirror";
  // The eye's image behind the mirror: a straight line from it to the target crosses the glass
  // exactly where the light bounces.
  const image = eye.clone().addScaledVector(normal, -2 * eyeHeight);
  const bounce = image.clone().lerp(target, eyeHeight / (eyeHeight + targetHeight));
  if (bounce.distanceTo(centre) > MIRROR_RADIUS) return "outside-mirror";
  if (surfaceNormal.dot(bounce.clone().sub(target)) <= 0) return "faces-away";
  if (blocked(firstHit(eye, bounce, blockers)) || blocked(firstHit(bounce, target, blockers)))
    return "blocked";
  return "seen";
}

/**
 * Follows a line of sight: if it meets the face of the mirror before anything else, returns the
 * reflected ray that carries on from there.
 */
export function reflectRay(
  sight: THREE.Ray,
  pose: MirrorPose,
  blockers: THREE.Object3D[],
): THREE.Ray | null {
  const centre = new THREE.Vector3(...pose.position);
  const normal = mirrorNormal(pose);
  if (sight.direction.dot(normal) >= 0) return null;
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, centre);
  const point = sight.intersectPlane(plane, new THREE.Vector3());
  if (!point || point.distanceTo(centre) > MIRROR_RADIUS) return null;
  if (blocked(firstHit(sight.origin, point, blockers))) return null;
  const direction = sight.direction.clone().reflect(normal);
  return new THREE.Ray(point.addScaledVector(direction, EDGE), direction);
}
