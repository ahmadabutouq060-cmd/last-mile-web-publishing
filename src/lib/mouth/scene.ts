import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { OPENING, buildMouth, paintSurface, surfaceAtFace } from "./anatomy";
import { placeFinding, practiceSetup } from "./exercise";
import {
  MIRROR_RADIUS,
  mirrorNormal,
  mirrorSight,
  reflectRay,
  type MirrorPose,
  type Sight,
} from "./mirror";
import { toothByFdi, type PracticeTooth, type Surface } from "./teeth";

export type Mark = { point: THREE.Vector3; normal: THREE.Vector3 };

export type MouthView = {
  selected: number | null;
  surface: Surface | null;
  arches: "both" | "upper" | "lower";
  soft: { gums: boolean; palate: boolean; tongue: boolean };
  mirror: MirrorPose | null;
  explorer: boolean;
  /** The simulated finding of the mirror exercise. */
  finding: Mark | null;
};

export type MouthPick = {
  fdi: number;
  surface: Surface;
  viaMirror: boolean;
  onFinding: boolean;
};

export type MouthHandlers = {
  onPick: (pick: MouthPick) => void;
  /** The student dragged the mirror somewhere else. */
  onMirrorMove: (position: [number, number, number]) => void;
  onContextLost: () => void;
};

/** Directions the mirror can be nudged in, relative to the tooth it is used on. */
export type Nudge = "mesial" | "distal" | "facial" | "lingual" | "up" | "down";

export type MouthPreset = "front" | "upper" | "lower" | "right" | "left";

type Camera = { position: THREE.Vector3; target: THREE.Vector3 };
const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const PRESETS: Record<MouthPreset, Camera> = {
  front: { position: at(0, 12, 150), target: at(0, 0, -6) },
  // Looking up at the upper teeth and down at the lower ones.
  upper: { position: at(0, -105, 12), target: at(0, OPENING, -4) },
  lower: { position: at(0, 105, 12), target: at(0, -OPENING, -4) },
  right: { position: at(-140, 8, 30), target: at(0, 0, -6) },
  left: { position: at(140, 8, 30), target: at(0, 0, -6) },
};

/** Throws when the browser cannot create a WebGL context. */
export function createMouthScene(container: HTMLElement, handlers: MouthHandlers) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  const ratio = Math.min(window.devicePixelRatio, 2);
  renderer.setPixelRatio(ratio);
  const canvas = renderer.domElement;
  canvas.style.display = "block";
  canvas.style.touchAction = "none";
  canvas.setAttribute("aria-hidden", "true");
  container.appendChild(canvas);
  const caption = document.createElement("span");
  caption.className =
    "pointer-events-none absolute rounded bg-card/90 px-1.5 py-0.5 text-[11px] font-semibold text-foreground";
  caption.setAttribute("aria-hidden", "true");
  caption.hidden = true;
  container.appendChild(caption);

  const scene = new THREE.Scene();
  // The mirror reflects this colour where there is nothing to reflect.
  scene.background = new THREE.Color(0xeef2f5);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb59a92, 1.5));
  const light = (intensity: number, x: number, y: number, z: number) => {
    const lamp = new THREE.DirectionalLight(0xffffff, intensity);
    lamp.position.set(x, y, z);
    scene.add(lamp);
  };
  light(1.1, 30, 60, 80);
  light(0.7, -20, -70, 50);
  light(0.4, -60, 10, -20);

  const mouth = buildMouth();
  for (const model of mouth.teeth.values()) scene.add(model.crown, model.roots);
  const soft = [mouth.gums.upper, mouth.gums.lower, mouth.palate, mouth.tongue];
  scene.add(...soft);

  // The mirror: a true planar reflection of this scene, with a rim and a handle.
  const mirror = new THREE.Group();
  const glass = new Reflector(new THREE.CircleGeometry(MIRROR_RADIUS, 48), {
    textureWidth: 768,
    textureHeight: 768,
    color: 0xb8bec4,
    clipBias: 0.003,
  });
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa4ad, metalness: 0.6, roughness: 0.3 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(MIRROR_RADIUS + 0.35, 0.45, 10, 48), steel);
  const back = new THREE.Mesh(new THREE.CircleGeometry(MIRROR_RADIUS, 48), steel);
  back.position.z = -0.25;
  back.rotation.y = Math.PI;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 34, 10), steel);
  mirror.add(glass, rim, back);
  mirror.visible = false;
  scene.add(mirror, handle);
  handle.visible = false;

  const probe = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 24, 8), steel);
  shaft.position.y = 16;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.45, 5, 8), steel);
  tip.rotation.x = Math.PI;
  tip.position.y = 2.5;
  probe.add(shaft, tip);
  probe.visible = false;
  scene.add(probe);

  const mark = new THREE.Mesh(
    new THREE.SphereGeometry(1.25, 20, 14),
    new THREE.MeshStandardMaterial({ color: 0x3b2410, roughness: 0.9 }),
  );
  mark.visible = false;
  scene.add(mark);

  const camera = new THREE.PerspectiveCamera(34, 1, 1, 600);
  const closeUp = new THREE.PerspectiveCamera(10, 1, 1, 600);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minDistance = 18;
  controls.maxDistance = 220;

  let view: MouthView | null = null;
  /** Where the close-up sits, in CSS pixels from the top left of the canvas. */
  let inset: { left: number; top: number; size: number } | null = null;

  function draw() {
    const width = container.clientWidth;
    const height = container.clientHeight;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, width, height);
    renderer.render(scene, camera);
    inset = null;
    caption.hidden = true;
    if (!view?.mirror) return;
    // The close-up is the same eye looking at the same mirror, only magnified.
    const size = Math.round(Math.min(width, height) * 0.42);
    const centre = new THREE.Vector3(...view.mirror.position);
    // In the corner furthest from the mirror itself, so that it never covers what it magnifies.
    camera.updateMatrixWorld();
    const onScreen = centre.clone().project(camera);
    inset = {
      left: onScreen.x > 0 ? 8 : width - size - 8,
      top: onScreen.y > 0 ? height - size - 8 : 8,
      size,
    };
    closeUp.position.copy(camera.position);
    closeUp.up.copy(camera.up);
    closeUp.lookAt(centre);
    closeUp.fov = THREE.MathUtils.radToDeg(
      2 * Math.atan((MIRROR_RADIUS * 1.2) / closeUp.position.distanceTo(centre)),
    );
    closeUp.updateProjectionMatrix();
    closeUp.updateMatrixWorld();
    const bottom = height - inset.top - size;
    renderer.setScissorTest(true);
    renderer.setScissor(inset.left, bottom, size, size);
    renderer.setViewport(inset.left, bottom, size, size);
    renderer.render(scene, closeUp);
    renderer.setScissorTest(false);
    caption.hidden = false;
    caption.style.left = `${inset.left + 4}px`;
    caption.style.top = `${inset.top + 4}px`;
  }

  let frame = 0;
  const render = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      draw();
    });
  };
  controls.addEventListener("change", render);

  let moving = 0;
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  function goTo({ position, target }: Camera) {
    cancelAnimationFrame(moving);
    const fromPosition = camera.position.clone();
    const fromTarget = controls.target.clone();
    let step = still ? 23 : 0;
    const advance = () => {
      step += 1;
      const t = THREE.MathUtils.smoothstep(step / 24, 0, 1);
      camera.position.lerpVectors(fromPosition, position, t);
      controls.target.lerpVectors(fromTarget, target, t);
      controls.update();
      render();
      if (step < 24) moving = requestAnimationFrame(advance);
    };
    advance();
  }

  /** Stops any animation and puts the camera there at once. */
  function place({ position, target }: Camera) {
    cancelAnimationFrame(moving);
    camera.position.copy(position);
    controls.target.copy(target);
    controls.update();
    render();
  }

  const solids = () => {
    const list: THREE.Object3D[] = [];
    for (const model of mouth.teeth.values()) {
      if (model.crown.visible) list.push(model.crown);
      if (model.roots.visible) list.push(...model.roots.children);
    }
    return list.concat(soft.filter((object) => object.visible));
  };

  function update(next: MouthView) {
    view = next;
    for (const model of mouth.teeth.values()) {
      const { fdi, arch } = model.tooth;
      const shown = next.arches === "both" || next.arches === arch;
      const chosen = next.selected === fdi;
      model.crown.visible = shown;
      // Roots are inside the gums, so they are drawn only when the gums are taken away.
      model.roots.visible = shown && !next.soft.gums;
      const material = model.crown.material as THREE.MeshStandardMaterial;
      material.emissive.set(chosen ? 0x0f766e : 0x000000);
      material.emissiveIntensity = next.surface ? 0.12 : 0.4;
      paintSurface(model, chosen ? next.surface : null);
    }
    const upper = next.arches !== "lower";
    const lower = next.arches !== "upper";
    mouth.gums.upper.visible = next.soft.gums && upper;
    mouth.gums.lower.visible = next.soft.gums && lower;
    mouth.palate.visible = next.soft.palate && upper;
    mouth.tongue.visible = next.soft.tongue && lower;

    mirror.visible = handle.visible = next.mirror !== null;
    if (next.mirror) {
      mirror.position.set(...next.mirror.position);
      const normal = mirrorNormal(next.mirror);
      mirror.lookAt(mirror.position.clone().add(normal));
      // The handle leaves the rim towards the front of the mouth, in the plane of the glass.
      const forward = new THREE.Vector3(0, 0, 1).addScaledVector(normal, -normal.z);
      if (forward.lengthSq() < 0.01) forward.set(1, 0, 0);
      forward.normalize();
      handle.position.copy(mirror.position).addScaledVector(forward, MIRROR_RADIUS + 17);
      handle.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), forward);
    }
    mark.visible = next.finding !== null;
    if (next.finding) {
      mark.position.copy(next.finding.point);
      // Flattened against the surface.
      mark.scale.set(1, 1, 0.35);
      mark.lookAt(next.finding.point.clone().add(next.finding.normal));
    }
    if (!next.explorer) probe.visible = false;
    scene.updateMatrixWorld();
    render();
  }

  const raycaster = new THREE.Raycaster();
  function pick(event: PointerEvent) {
    const box = canvas.getBoundingClientRect();
    let x = event.clientX - box.left;
    let y = event.clientY - box.top;
    let lens: THREE.PerspectiveCamera = camera;
    let width = box.width;
    let height = box.height;
    const inClose = inCloseUp(x, y);
    if (inClose) {
      x -= inset!.left;
      y -= inset!.top;
      width = height = inset!.size;
      lens = closeUp;
    }
    raycaster.setFromCamera(new THREE.Vector2((x / width) * 2 - 1, -(y / height) * 2 + 1), lens);
    const blockers = solids();
    let viaMirror = false;
    let ray = raycaster.ray.clone();
    const bounced = view?.mirror ? reflectRay(ray, view.mirror, blockers) : null;
    if (bounced) {
      viaMirror = true;
      ray = bounced;
    }
    const caster = new THREE.Raycaster(ray.origin, ray.direction);
    const found = caster.intersectObjects(blockers, false)[0];
    return { found, viaMirror };
  }

  const inCloseUp = (x: number, y: number) =>
    inset !== null &&
    x >= inset.left &&
    x <= inset.left + inset.size &&
    y >= inset.top &&
    y <= inset.top + inset.size;

  function onMirror(event: PointerEvent) {
    if (!view?.mirror) return false;
    const box = canvas.getBoundingClientRect();
    // The close-up lies over the main view; a press there never grabs the mirror behind it.
    if (inCloseUp(event.clientX - box.left, event.clientY - box.top)) return false;
    raycaster.setFromCamera(
      new THREE.Vector2(
        ((event.clientX - box.left) / box.width) * 2 - 1,
        -((event.clientY - box.top) / box.height) * 2 + 1,
      ),
      camera,
    );
    // The handle and the rim are what is dragged; the glass is for looking and touching through.
    return raycaster.intersectObjects([rim, handle], false).length > 0;
  }

  let pressed: { x: number; y: number } | null = null;
  let drag: { plane: THREE.Plane; offset: THREE.Vector3 } | null = null;
  const pointOn = (event: PointerEvent, plane: THREE.Plane) => {
    const box = canvas.getBoundingClientRect();
    raycaster.setFromCamera(
      new THREE.Vector2(
        ((event.clientX - box.left) / box.width) * 2 - 1,
        -((event.clientY - box.top) / box.height) * 2 + 1,
      ),
      camera,
    );
    return raycaster.ray.intersectPlane(plane, new THREE.Vector3());
  };
  const down = (event: PointerEvent) => {
    if (event.button !== 0) return;
    pressed = { x: event.clientX, y: event.clientY };
    if (onMirror(event)) {
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
        camera.getWorldDirection(new THREE.Vector3()),
        mirror.position,
      );
      const start = pointOn(event, plane);
      if (!start) return;
      drag = { plane, offset: mirror.position.clone().sub(start) };
      controls.enabled = false;
    }
  };
  const move = (event: PointerEvent) => {
    if (!drag) return;
    const point = pointOn(event, drag.plane);
    if (!point) return;
    point.add(drag.offset);
    handlers.onMirrorMove([point.x, point.y, point.z]);
  };
  const release = () => {
    drag = null;
    pressed = null;
    controls.enabled = true;
  };
  const up = (event: PointerEvent) => {
    const click =
      !drag && pressed && Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) < 6;
    release();
    if (!click) return;
    const { found, viaMirror } = pick(event);
    const fdi = found?.object.userData["fdi"] as number | undefined;
    if (!found?.face || !fdi) return;
    const model = mouth.teeth.get(fdi)!;
    const onCrown = found.object === model.crown;
    const surface = onCrown ? surfaceAtFace(model, found.face) : ("facial" as const);
    if (view?.explorer) {
      // The probe rests its tip on the touched point, standing away from the surface.
      const normal = found.face.normal.clone().normalize();
      if (normal.dot(found.point.clone().sub(model.centre)) < 0) normal.negate();
      probe.position.copy(found.point);
      probe.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        normal.add(new THREE.Vector3(0, 0, 1.2)).normalize(),
      );
      probe.visible = true;
      render();
    }
    const finding = view?.finding;
    handlers.onPick({
      fdi,
      surface,
      viaMirror,
      onFinding: !!finding && found.point.distanceTo(finding.point) < 2,
    });
  };
  canvas.addEventListener("pointerdown", down, { capture: true });
  canvas.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", release);
  const lost = (event: Event) => {
    event.preventDefault();
    handlers.onContextLost();
  };
  canvas.addEventListener("webglcontextlost", lost);

  const resize = () => {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height);
    camera.aspect = width / height;
    // A narrow screen keeps the whole width of the arches in view.
    camera.fov = width / height < 1 ? 34 / Math.max(0.6, width / height) : 34;
    camera.updateProjectionMatrix();
    render();
  };
  const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
  observer?.observe(container);
  resize();
  place(PRESETS.front);

  return {
    update,
    preset: (name: MouthPreset) => goTo(PRESETS[name]),
    /** Turns to one tooth, from outside and a little towards its biting surface. */
    focus(fdi: number) {
      const model = mouth.teeth.get(fdi)!;
      const { occlusal, facial } = model.directions;
      const direction = occlusal
        .clone()
        .multiplyScalar(1)
        .addScaledVector(facial, toothByFdi(fdi).position <= 3 ? 1.3 : 0.45)
        .normalize();
      goTo({
        position: model.centre.clone().addScaledVector(direction, 70),
        target: model.centre.clone(),
      });
    },
    /** Puts the eye where the mirror exercise looks from. */
    look(eye: THREE.Vector3, target: THREE.Vector3) {
      place({ position: eye, target });
    },
    rotate(yaw: number, pitch: number) {
      const offset = camera.position.clone().sub(controls.target);
      const spherical = new THREE.Spherical().setFromVector3(offset);
      spherical.theta += yaw;
      spherical.phi = THREE.MathUtils.clamp(spherical.phi + pitch, 0.05, Math.PI - 0.05);
      place({
        position: controls.target.clone().add(offset.setFromSpherical(spherical)),
        target: controls.target.clone(),
      });
    },
    zoom(factor: number) {
      const offset = camera.position.clone().sub(controls.target).multiplyScalar(factor);
      offset.clampLength(controls.minDistance, controls.maxDistance);
      place({ position: controls.target.clone().add(offset), target: controls.target.clone() });
    },
    /** What the mirror shows of a surface point from where the student is looking now. */
    sight(pose: MirrorPose, mark: Mark): Sight {
      scene.updateMatrixWorld();
      return mirrorSight(camera.position, pose, mark.point, mark.normal, solids());
    },
    /** A simulated finding on a practice tooth, and where to look and start from. */
    practice(fdi: PracticeTooth, place: number) {
      scene.updateMatrixWorld();
      const finding = placeFinding(mouth, fdi, place);
      return { finding, ...practiceSetup(mouth, fdi) };
    },
    /** A starting pose for the mirror beside a tooth, facing the student. */
    mirrorBeside(fdi: number): MirrorPose {
      const { centre, directions } = mouth.teeth.get(fdi)!;
      const spot = centre
        .clone()
        .addScaledVector(directions.lingual, 12)
        .addScaledVector(directions.occlusal, 8);
      const facing = camera.position.clone().sub(spot).normalize();
      return {
        position: [spot.x, spot.y, spot.z],
        yaw: Math.atan2(facing.x, facing.z),
        pitch: Math.asin(THREE.MathUtils.clamp(facing.y, -1, 1)),
      };
    },
    nudged(pose: MirrorPose, fdi: number, nudge: Nudge): MirrorPose {
      const { directions } = mouth.teeth.get(fdi)!;
      const direction =
        nudge === "up" || nudge === "down"
          ? new THREE.Vector3(0, nudge === "up" ? 1 : -1, 0)
          : directions[nudge];
      const [x, y, z] = pose.position;
      const next = new THREE.Vector3(x, y, z).addScaledVector(direction, 1.5);
      return { ...pose, position: [next.x, next.y, next.z] };
    },
    dispose() {
      release();
      cancelAnimationFrame(frame);
      cancelAnimationFrame(moving);
      observer?.disconnect();
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", release);
      canvas.removeEventListener("webglcontextlost", lost);
      controls.dispose();
      glass.dispose();
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        mesh.geometry?.dispose();
        (mesh.material as THREE.Material | undefined)?.dispose();
      });
      renderer.dispose();
      canvas.remove();
      caption.remove();
    },
    setCaption(text: string) {
      caption.textContent = text;
    },
  };
}
export type MouthScene = ReturnType<typeof createMouthScene>;
