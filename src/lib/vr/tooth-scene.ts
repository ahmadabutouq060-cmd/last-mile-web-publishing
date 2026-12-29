import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { createInputOwner, type HandTarget, type Point } from "@/lib/interaction/input";
import { occlusalHeight, type LesionField } from "./tooth-math";
import { STRUCTURES, buildMolar, type Structure } from "./tooth-meshes";

export type View = {
  visible: Record<Structure, boolean>;
  selected: Structure | null;
  /** The exercise's lesion, or null to show a healthy tooth. */
  lesion: LesionField | null;
  cursor: { x: number; z: number } | null;
  /** Cuts away the cheek side to show the inside. */
  cutaway: boolean;
  /** Names to draw on the model, or null for none. */
  labels: Record<Structure, string> | null;
};

export type Preset = "angled" | "cheek" | "side" | "top";

export type SceneHandlers = {
  /** A click that was not a drag, on a structure and at a point of the model. */
  onPick: (structure: Structure, x: number, z: number, onTop: boolean) => void;
  /** Return true to use this press for an instrument instead of rotating the view. */
  onToolStart: (x: number, z: number) => boolean;
  onToolMove: (x: number, z: number) => void;
  onContextLost: () => void;
};

const CAMERA: Record<Preset, [number, number, number]> = {
  angled: [2.6, 3.4, 11],
  cheek: [0, 0, 11.5],
  side: [-11.5, 0, 0],
  top: [0, 10, 0.05],
};

/** Where each name points: on the cut face, and on the outer surface. */
const ANCHORS: Record<Structure, { cut: THREE.Vector3; whole: THREE.Vector3 }> = {
  enamel: {
    cut: new THREE.Vector3(-1.15, 1.35, 0),
    whole: new THREE.Vector3(-0.5, 1.45, 1.1),
  },
  dentin: { cut: new THREE.Vector3(0.75, 0.75, 0), whole: new THREE.Vector3(0.3, 0.9, 0.95) },
  pulp: { cut: new THREE.Vector3(0, 0.35, 0), whole: new THREE.Vector3(0, 0.35, 0.45) },
  root: { cut: new THREE.Vector3(-0.9, -1.7, 0), whole: new THREE.Vector3(0.75, -1.7, 0.6) },
};

/** Throws when the browser cannot create a WebGL context. */
export function createToothScene(container: HTMLElement, handlers: SceneHandlers) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.localClippingEnabled = true;
  const canvas = renderer.domElement;
  canvas.style.display = "block";
  canvas.style.touchAction = "none";
  canvas.setAttribute("aria-hidden", "true");
  container.appendChild(canvas);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x7a6f68, 1.5));
  const light = (intensity: number, x: number, y: number, z: number) => {
    const lamp = new THREE.DirectionalLight(0xffffff, intensity);
    lamp.position.set(x, y, z);
    scene.add(lamp);
  };
  light(1.6, 3, 6, 5);
  light(0.5, -6, 1, 3);
  light(0.9, -2, 3, -6);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  const molar = buildMolar();
  for (const name of STRUCTURES) scene.add(molar.groups[name]);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.15, 0.018, 8, 40),
    new THREE.MeshBasicMaterial({ color: 0x0b6e69, depthTest: false }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.renderOrder = 2;
  ring.visible = false;
  scene.add(ring);

  const tags = {} as Record<Structure, HTMLSpanElement>;
  for (const name of STRUCTURES) {
    const tag = document.createElement("span");
    tag.className =
      "pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border border-primary bg-card px-2 py-0.5 text-xs font-semibold text-foreground shadow-sm";
    tag.setAttribute("aria-hidden", "true");
    tag.hidden = true;
    container.appendChild(tag);
    tags[name] = tag;
  }

  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minDistance = 4;
  controls.maxDistance = 18;

  let view: View | null = null;
  const projected = new THREE.Vector3();
  function placeTags() {
    if (!view) return;
    const offset = camera.position.clone().sub(controls.target);
    const fromAbove = offset.y / offset.length() > 0.8;
    const behind = offset.z < -0.5;
    for (const name of STRUCTURES) {
      const tag = tags[name];
      // Do not name what the camera cannot see: the root from above, or the cut face from behind.
      tag.style.visibility =
        (name === "root" && fromAbove && !view.cutaway) || (view.cutaway && behind)
          ? "hidden"
          : "visible";
      projected.copy(ANCHORS[name][view.cutaway ? "cut" : "whole"]);
      // Seen from the back, the name moves to the back surface.
      if (!view.cutaway && behind) projected.z = -projected.z;
      projected.project(camera);
      tag.style.left = `${((projected.x + 1) / 2) * 100}%`;
      tag.style.top = `${((1 - projected.y) / 2) * 100}%`;
    }
  }

  let frame = 0;
  const render = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      renderer.render(scene, camera);
      placeTags();
    });
  };
  controls.addEventListener("change", render);

  function preset(name: Preset) {
    controls.target.set(0, view?.lesion && !view.cutaway ? 0.8 : -0.35, 0);
    camera.position.set(...CAMERA[name]);
    controls.update();
    render();
  }
  const resetView = () => preset(view?.cutaway ? "cheek" : view?.lesion ? "top" : "angled");

  const cut = [new THREE.Plane(new THREE.Vector3(0, 0, -1), 0)];

  function update(next: View) {
    const changedMode = !view || view.lesion !== next.lesion || view.cutaway !== next.cutaway;
    view = next;
    molar.showLesion(next.lesion);
    // A part is named only when it can actually be seen.
    const exposed: Record<Structure, boolean> = {
      enamel: true,
      dentin: next.cutaway || !next.visible.enamel || next.selected === "dentin",
      pulp:
        next.cutaway || (!next.visible.enamel && !next.visible.dentin) || next.selected === "pulp",
      root: true,
    };
    for (const name of STRUCTURES) {
      const group = molar.groups[name];
      group.visible = next.visible[name];
      for (const child of group.children) {
        const mesh = child as THREE.Mesh;
        const material = mesh.material as THREE.MeshPhysicalMaterial;
        const isCap = mesh.userData["cap"] === true;
        if (isCap) mesh.visible = next.cutaway;
        material.clippingPlanes = next.cutaway && !isCap ? cut : null;
        const chosen = next.selected === name;
        // Other structures fade so that the chosen one can be seen even when it is inside.
        const faded = next.selected !== null && !chosen;
        material.emissive.set(chosen ? 0x0f766e : 0x000000);
        material.emissiveIntensity = 0.55;
        material.transparent = faded;
        material.opacity = faded ? 0.14 : 1;
        material.depthWrite = !faded;
        material.needsUpdate = true;
      }
      const tag = tags[name];
      tag.textContent = next.labels?.[name] ?? "";
      tag.hidden =
        !next.labels ||
        !next.visible[name] ||
        !exposed[name] ||
        (next.selected !== null && next.selected !== name);
    }
    ring.visible = next.cursor !== null;
    if (next.cursor) {
      const { x, z } = next.cursor;
      const removed = next.lesion?.removedAt(x, z) ?? 0;
      ring.position.set(x, occlusalHeight(x, z) - removed + 0.05, z);
    }
    if (changedMode) resetView();
    else render();
  }

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const where = (event: PointerEvent): Point => {
    const box = canvas.getBoundingClientRect();
    return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
  };
  function hit(at: Point) {
    pointer.set(at.x * 2 - 1, 1 - at.y * 2);
    raycaster.setFromCamera(pointer, camera);
    const targets = STRUCTURES.filter((name) => molar.groups[name].visible)
      .flatMap((name) => molar.groups[name].children)
      .filter((child) => child.visible);
    const found = raycaster.intersectObjects(targets, false).find((i) => {
      const mesh = i.object as THREE.Mesh;
      if ((mesh.material as THREE.Material).transparent) return false;
      // The half that was cut away cannot be clicked.
      return !view?.cutaway || mesh.userData["cap"] === true || i.point.z <= 0.01;
    });
    if (!found) return null;
    const structure = found.object.userData["structure"] as Structure;
    const { x, y, z } = found.point;
    const onTop =
      found.object.userData["cap"] !== true &&
      (structure === "enamel" || structure === "dentin") &&
      y > 1;
    return { structure, x, z, onTop };
  }

  // One source holds the tooth at a time: a pointer or the camera hand.
  const owner = createInputOwner();
  let pressed: Point | null = null;
  let tool: { x: number; z: number } | null = null;
  let repeat = 0;
  const stopTool = () => {
    tool = null;
    window.clearInterval(repeat);
    repeat = 0;
    controls.enabled = true;
  };
  function startTool(at: ReturnType<typeof hit>) {
    if (!at?.onTop || !handlers.onToolStart(at.x, at.z)) return false;
    controls.enabled = false;
    tool = { x: at.x, z: at.z };
    // Holding still keeps cutting, as a running bur would.
    repeat = window.setInterval(() => tool && handlers.onToolMove(tool.x, tool.z), 90);
    return true;
  }
  const apart = (a: Point, b: Point) =>
    Math.hypot((a.x - b.x) * canvas.clientWidth, (a.y - b.y) * canvas.clientHeight);
  function finish(source: string, at: Point | null) {
    if (!owner.owns(source)) return;
    const usedTool = repeat !== 0;
    const start = pressed;
    stopTool();
    pressed = null;
    owner.release(source);
    if (!usedTool && start && at && apart(at, start) < (source === "hand" ? 18 : 5)) {
      const found = hit(at);
      if (found) handlers.onPick(found.structure, found.x, found.z, found.onTop);
    }
  }

  const source = (event: PointerEvent) => `pointer:${event.pointerId}`;
  const down = (event: PointerEvent) => {
    if (event.button !== 0 || !owner.claim(source(event))) return;
    pressed = where(event);
    if (startTool(hit(pressed))) canvas.setPointerCapture?.(event.pointerId);
  };
  const move = (event: PointerEvent) => {
    if (!tool || !owner.owns(source(event))) return;
    const at = hit(where(event));
    if (at?.onTop) tool = { x: at.x, z: at.z };
  };
  const up = (event: PointerEvent) => finish(source(event), where(event));
  const cancel = (event: PointerEvent) => finish(source(event), null);
  // Capture, so that rotation is switched off before the controls see the same press.
  canvas.addEventListener("pointerdown", down, { capture: true });
  canvas.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", cancel);
  canvas.addEventListener("lostpointercapture", cancel);

  /** For the camera hand: a pinch turns the tooth ("inspect") or works on it ("use"). */
  let mode: "inspect" | "use" = "inspect";
  let handAt: Point = { x: 0.5, y: 0.5 };
  const hand: HandTarget = {
    aim: (at) => (mode === "use" && hit(at)?.onTop ? "✚" : null),
    grab(at) {
      if (!owner.claim("hand")) return;
      controls.enabled = false;
      pressed = handAt = at;
      if (mode === "use") startTool(hit(at));
    },
    move(at) {
      if (!owner.owns("hand")) return;
      if (mode === "inspect") rotate(-(at.x - handAt.x) * 4, -(at.y - handAt.y) * 3);
      else if (repeat) {
        const found = hit(at);
        // Off the biting surface the tool stops cutting until it is back.
        tool = found?.onTop ? { x: found.x, z: found.z } : null;
      }
      handAt = at;
    },
    release() {
      // Turning the tooth is not a tap on it.
      finish("hand", mode === "use" ? handAt : null);
    },
    cancel: () => finish("hand", null),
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
    camera.updateProjectionMatrix();
    render();
  };
  const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
  observer?.observe(container);
  resize();

  function rotate(yaw: number, pitch: number) {
    const offset = camera.position.clone().sub(controls.target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    spherical.theta += yaw;
    spherical.phi = Math.min(Math.PI - 0.05, Math.max(0.05, spherical.phi + pitch));
    camera.position.copy(controls.target).add(offset.setFromSpherical(spherical));
    controls.update();
    render();
  }

  return {
    update,
    preset,
    resetView,
    rotate,
    hand,
    setHandMode(next: "inspect" | "use") {
      hand.cancel();
      mode = next;
    },
    zoom(factor: number) {
      const offset = camera.position.clone().sub(controls.target).multiplyScalar(factor);
      offset.clampLength(controls.minDistance, controls.maxDistance);
      camera.position.copy(controls.target).add(offset);
      controls.update();
      render();
    },
    dispose() {
      stopTool();
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      canvas.removeEventListener("lostpointercapture", cancel);
      canvas.removeEventListener("webglcontextlost", lost);
      controls.dispose();
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        mesh.geometry?.dispose();
        (mesh.material as THREE.Material | undefined)?.dispose();
      });
      renderer.dispose();
      canvas.remove();
      for (const name of STRUCTURES) tags[name].remove();
    },
  };
}
