import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { createInputOwner, type HandTarget, type Point } from "@/lib/interaction/input";
import { startMouthXr, type XrWords } from "@/lib/xr/mouth-xr";
import { OPENING, buildMouth, buildTooth, paintSurface, surfaceAtFace } from "./anatomy";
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
  /** The hand holding the mirror rolled, in radians. */
  onMirrorTurn?: (radians: number) => void;
  /** The inspection copy was picked up, let go, or turned by some radians. */
  onCopy?: (event: CopyEvent) => void;
};

export type CopyEvent = { type: "grab" } | { type: "release" } | { type: "turn"; radians: number };

/** What dragging the inspection copy does. */
export type CopyDrag = "move" | "rotate";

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
  const stage = new THREE.Group();
  scene.add(stage);
  for (const model of mouth.teeth.values()) stage.add(model.crown, model.roots);
  const soft = [mouth.gums.upper, mouth.gums.lower, mouth.palate, mouth.tongue];
  stage.add(...soft);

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

  // The inspection copy lives in its own scene, drawn on top: it is never part of the mouth, its
  // reflections or what blocks a view.
  const bench = new THREE.Scene();
  bench.add(new THREE.HemisphereLight(0xffffff, 0x8a7d78, 2.2));
  const benchLamp = new THREE.DirectionalLight(0xffffff, 1);
  benchLamp.position.set(2, 3, 5);
  bench.add(benchLamp);
  const benchCamera = new THREE.PerspectiveCamera(34, 1, 1, 600);
  const BENCH = 120;
  let copy: {
    fdi: number;
    holder: THREE.Group;
    tooth: THREE.Group;
    plate: THREE.Mesh;
    /** Where it sits, in the view's own coordinates (-1 to 1). */
    at: THREE.Vector2;
  } | null = null;
  let copyDrag: CopyDrag = "move";

  /** A separate tooth built the same way, centred on its own origin. */
  function makeCopy(fdi: number) {
    const model = buildTooth(toothByFdi(fdi));
    const inner = new THREE.Group();
    inner.add(model.crown, model.roots);
    inner.position
      .copy(new THREE.Box3().setFromObject(inner).getCenter(new THREE.Vector3()))
      .negate();
    const turned = new THREE.Group();
    turned.add(inner);
    // Its cheek or lip side towards the student.
    turned.quaternion.setFromUnitVectors(model.directions.facial, new THREE.Vector3(0, 0, 1));
    const tooth = new THREE.Group();
    tooth.add(turned);
    return tooth;
  }
  function discard(object: THREE.Object3D) {
    object.traverse((child) => {
      const mesh = child as THREE.Mesh;
      mesh.geometry?.dispose();
      (mesh.material as THREE.Material | undefined)?.dispose();
    });
    object.removeFromParent();
  }
  function placeCopy() {
    if (!copy) return;
    const half = BENCH * Math.tan(THREE.MathUtils.degToRad(benchCamera.fov / 2));
    copy.holder.position.set(copy.at.x * half * benchCamera.aspect, copy.at.y * half, -BENCH);
  }
  function inspect(fdi: number | null) {
    if (copy?.fdi === fdi) return;
    if (copy) discard(copy.holder);
    copy = null;
    if (fdi !== null) {
      const holder = new THREE.Group();
      const tooth = makeCopy(fdi);
      tooth.scale.setScalar(1.25);
      const plate = new THREE.Mesh(
        new THREE.CircleGeometry(19, 48),
        new THREE.MeshBasicMaterial({
          color: 0x0f2a43,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
        }),
      );
      plate.position.z = -18;
      holder.add(plate, tooth);
      bench.add(holder);
      copy = { fdi, holder, tooth, plate, at: new THREE.Vector2(-0.5, -0.1) };
      placeCopy();
    }
    render();
  }
  function turnCopy(x: number, y: number, z: number) {
    if (!copy) return;
    copy.tooth.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), y);
    copy.tooth.rotateOnWorldAxis(new THREE.Vector3(1, 0, 0), x);
    copy.tooth.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), z);
    handlers.onCopy?.({ type: "turn", radians: Math.abs(x) + Math.abs(y) + Math.abs(z) });
    render();
  }

  let view: MouthView | null = null;
  let disposed = false;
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
    if (copy) {
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(bench, benchCamera);
      renderer.autoClear = true;
    }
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
    // A headset session draws the scene itself.
    if (frame || renderer.xr.isPresenting) return;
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
  const ndc = (at: Point) => new THREE.Vector2(at.x * 2 - 1, 1 - at.y * 2);
  /** A pointer position as a place in the view, from 0 to 1. */
  const where = (event: PointerEvent): Point => {
    const box = canvas.getBoundingClientRect();
    return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
  };
  const inCloseUp = (at: Point) => {
    const x = at.x * container.clientWidth;
    const y = at.y * container.clientHeight;
    return (
      inset !== null &&
      x >= inset.left &&
      x <= inset.left + inset.size &&
      y >= inset.top &&
      y <= inset.top + inset.size
    );
  };

  /** What a line of sight through this place touches, by way of the mirror if it meets the glass. */
  function pick(at: Point) {
    let spot = at;
    let lens: THREE.PerspectiveCamera = camera;
    if (inCloseUp(at)) {
      spot = {
        x: (at.x * container.clientWidth - inset!.left) / inset!.size,
        y: (at.y * container.clientHeight - inset!.top) / inset!.size,
      };
      lens = closeUp;
    }
    raycaster.setFromCamera(ndc(spot), lens);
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

  function onCopyAt(at: Point) {
    if (!copy || inCloseUp(at)) return false;
    scene.updateMatrixWorld();
    bench.updateMatrixWorld();
    raycaster.setFromCamera(ndc(at), benchCamera);
    return raycaster.intersectObjects([copy.tooth, copy.plate], true).length > 0;
  }
  function onMirror(at: Point) {
    // The close-up lies over the main view; a press there never grabs the mirror behind it.
    if (!view?.mirror || inCloseUp(at)) return false;
    raycaster.setFromCamera(ndc(at), camera);
    // The handle and the rim are what is dragged; the glass is for looking and touching through.
    return raycaster.intersectObjects([rim, handle], false).length > 0;
  }

  function select(at: Point) {
    const { found, viaMirror } = pick(at);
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
  }

  // One source holds the scene at a time: a pointer, the camera hand or a headset.
  const owner = createInputOwner();
  type Grip =
    | { kind: "copy"; last: Point }
    | { kind: "mirror"; plane: THREE.Plane; offset: THREE.Vector3 }
    | { kind: "view"; start: Point; last: Point; moved: boolean };
  let grip: Grip | null = null;

  const pointOn = (at: Point, plane: THREE.Plane) => {
    raycaster.setFromCamera(ndc(at), camera);
    return raycaster.ray.intersectPlane(plane, new THREE.Vector3());
  };
  /** How far apart two places in the view are, in screen pixels. */
  const pixels = (a: Point, b: Point) =>
    Math.hypot((a.x - b.x) * canvas.clientWidth, (a.y - b.y) * canvas.clientHeight);

  function grab(source: string, at: Point) {
    if (grip || !owner.claim(source)) return;
    if (onCopyAt(at)) {
      grip = { kind: "copy", last: at };
      handlers.onCopy?.({ type: "grab" });
    } else if (onMirror(at)) {
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
        camera.getWorldDirection(new THREE.Vector3()),
        mirror.position,
      );
      const start = pointOn(at, plane);
      if (start) grip = { kind: "mirror", plane, offset: mirror.position.clone().sub(start) };
    }
    if (grip) controls.enabled = false;
    else grip = { kind: "view", start: at, last: at, moved: false };
    if (source === "hand") controls.enabled = false;
  }

  function drag(source: string, at: Point, twist = 0) {
    if (!grip || !owner.owns(source)) return;
    if (grip.kind === "copy" && copy) {
      const dx = at.x - grip.last.x;
      const dy = at.y - grip.last.y;
      if (copyDrag === "move") {
        copy.at.x = THREE.MathUtils.clamp(copy.at.x + dx * 2, -0.9, 0.9);
        copy.at.y = THREE.MathUtils.clamp(copy.at.y - dy * 2, -0.9, 0.9);
        placeCopy();
        if (twist) turnCopy(0, 0, twist);
        else render();
      } else if (dx || dy || twist) turnCopy(dy * 5, dx * 5, twist);
      grip.last = at;
    } else if (grip.kind === "mirror") {
      const point = pointOn(at, grip.plane);
      if (!point) return;
      point.add(grip.offset);
      handlers.onMirrorMove([point.x, point.y, point.z]);
      if (twist) handlers.onMirrorTurn?.(twist);
    } else if (grip.kind === "view") {
      grip.moved ||= pixels(at, grip.start) >= (source === "hand" ? 18 : 6);
      // A pointer turns the view through the orbit controls; a hand turns it here.
      if (source === "hand" && grip.moved) {
        rotate(-(at.x - grip.last.x) * 4, -(at.y - grip.last.y) * 3);
        grip.last = at;
      }
    }
  }

  function release(source: string, at: Point | null) {
    if (!owner.owns(source)) return;
    const was = grip;
    grip = null;
    owner.release(source);
    controls.enabled = true;
    if (was?.kind === "copy") handlers.onCopy?.({ type: "release" });
    // A tap, not a drag: choose what was touched. A lost hand passes no position and chooses nothing.
    if (was?.kind === "view" && at && !was.moved) select(at);
  }

  const source = (event: PointerEvent) => `pointer:${event.pointerId}`;
  let last: Point = { x: 0, y: 0 };
  const down = (event: PointerEvent) => {
    if (event.button !== 0) return;
    if (owner.current && !owner.owns(source(event))) {
      // A second finger is a zoom, not a tap.
      if (grip?.kind === "view") grip.moved = true;
      return;
    }
    last = where(event);
    grab(source(event), last);
    if (grip && grip.kind !== "view") canvas.setPointerCapture?.(event.pointerId);
  };
  const move = (event: PointerEvent) => drag(source(event), where(event));
  const up = (event: PointerEvent) => release(source(event), where(event));
  const cancel = (event: PointerEvent) => release(source(event), null);
  canvas.addEventListener("pointerdown", down, { capture: true });
  canvas.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", cancel);
  canvas.addEventListener("lostpointercapture", cancel);

  let handAt: Point = { x: 0.5, y: 0.5 };
  const hand: HandTarget = {
    aim(at) {
      if (onCopyAt(at)) return "⤧";
      if (onMirror(at)) return "◯";
      const fdi = pick(at).found?.object.userData["fdi"] as number | undefined;
      return fdi ? String(fdi) : null;
    },
    grab(at) {
      handAt = at;
      grab("hand", at);
    },
    move(at, twist) {
      handAt = at;
      drag("hand", at, twist);
    },
    release: () => release("hand", handAt),
    cancel: () => release("hand", null),
  };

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
    benchCamera.aspect = width / height;
    benchCamera.updateProjectionMatrix();
    placeCopy();
    render();
  };
  const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
  observer?.observe(container);
  resize();
  place(PRESETS.front);

  function rotate(yaw: number, pitch: number) {
    const offset = camera.position.clone().sub(controls.target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    spherical.theta += yaw;
    spherical.phi = THREE.MathUtils.clamp(spherical.phi + pitch, 0.05, Math.PI - 0.05);
    place({
      position: controls.target.clone().add(offset.setFromSpherical(spherical)),
      target: controls.target.clone(),
    });
  }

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
    rotate,
    hand,
    inspect,
    turnCopy,
    setCopyDrag(mode: CopyDrag) {
      copyDrag = mode;
    },
    /** Hands the view to a headset until the session ends. */
    async enterXr(
      session: XRSession,
      words: XrWords,
      nameOf: (fdi: number) => string,
      ended: () => void,
    ) {
      release(owner.current ?? "", null);
      owner.claim("xr");
      controls.enabled = false;
      cancelAnimationFrame(moving);
      cancelAnimationFrame(frame);
      frame = 0;
      inspect(null);
      const shown = view;
      // The whole mouth, without the desktop's mirror and instruments.
      if (view)
        update({
          ...view,
          arches: "both",
          mirror: null,
          explorer: false,
          selected: null,
          surface: null,
          finding: null,
        });
      const back = () => {
        if (disposed) return;
        owner.release("xr");
        controls.enabled = true;
        if (shown) update(shown);
        resize();
        ended();
      };
      try {
        await startMouthXr(session, {
          renderer,
          scene,
          camera,
          mouth: stage,
          crowns: () => [...mouth.teeth.values()].map((model) => model.crown),
          makeCopy,
          nameOf,
          onSelect: () => {},
          onEnd: back,
          words,
        });
      } catch (error) {
        back();
        throw error;
      }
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
      disposed = true;
      void renderer.xr.getSession()?.end();
      grip = null;
      inspect(null);
      cancelAnimationFrame(frame);
      frame = 1;
      cancelAnimationFrame(moving);
      observer?.disconnect();
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      canvas.removeEventListener("lostpointercapture", cancel);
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
