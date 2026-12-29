import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { occlusalHeight, type LesionField } from "./tooth-math";
import { STRUCTURES, buildMolar, type Structure } from "./tooth-meshes";

export type View = {
  visible: Record<Structure, boolean>;
  selected: Structure | null;
  /** The exercise's lesion, or null to show a healthy tooth. */
  lesion: LesionField | null;
  cursor: { x: number; z: number } | null;
};

export type SceneHandlers = {
  /** A click that was not a drag, on a structure and at a point of the model. */
  onPick: (structure: Structure, x: number, z: number, onTop: boolean) => void;
  /** Return true to use this press for an instrument instead of rotating the view. */
  onToolStart: (x: number, z: number) => boolean;
  onToolMove: (x: number, z: number) => void;
  onContextLost: () => void;
};

/** Throws when the browser cannot create a WebGL context. */
export function createToothScene(container: HTMLElement, handlers: SceneHandlers) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const canvas = renderer.domElement;
  canvas.style.display = "block";
  canvas.style.touchAction = "none";
  canvas.setAttribute("aria-hidden", "true");
  container.appendChild(canvas);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x6b7a86, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.7);
  sun.position.set(3, 6, 4);
  scene.add(sun);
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

  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minDistance = 4;
  controls.maxDistance = 18;

  let frame = 0;
  const render = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      renderer.render(scene, camera);
    });
  };
  controls.addEventListener("change", render);

  let lesionShown: LesionField | null = null;
  function resetView() {
    if (lesionShown) {
      // Looking down onto the biting surface.
      controls.target.set(0, 0.8, 0);
      camera.position.set(0, 9, 4.2);
    } else {
      controls.target.set(0, -0.35, 0);
      camera.position.set(2.6, 3.4, 11);
    }
    controls.update();
    render();
  }

  function update(view: View) {
    const changedMode = lesionShown !== view.lesion;
    lesionShown = view.lesion;
    molar.showLesion(view.lesion);
    for (const name of STRUCTURES) {
      const group = molar.groups[name];
      group.visible = view.visible[name];
      for (const child of group.children) {
        const material = (child as THREE.Mesh).material as THREE.MeshStandardMaterial;
        const chosen = view.selected === name;
        // Other structures fade so that the chosen one can be seen even when it is inside.
        const faded = view.selected !== null && !chosen;
        material.emissive.set(chosen ? 0x0f766e : 0x000000);
        material.emissiveIntensity = 0.55;
        material.transparent = faded;
        material.opacity = faded ? 0.18 : 1;
        material.depthWrite = !faded;
        material.needsUpdate = true;
      }
    }
    ring.visible = view.cursor !== null;
    if (view.cursor) {
      const { x, z } = view.cursor;
      const removed = view.lesion?.removedAt(x, z) ?? 0;
      ring.position.set(x, occlusalHeight(x, z) - removed + 0.05, z);
    }
    if (changedMode) resetView();
    else render();
  }

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  function hit(event: PointerEvent) {
    const box = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      -((event.clientY - box.top) / box.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, camera);
    const targets = STRUCTURES.filter((name) => molar.groups[name].visible).flatMap(
      (name) => molar.groups[name].children,
    );
    const found = raycaster
      .intersectObjects(targets, false)
      .find((i) => !((i.object as THREE.Mesh).material as THREE.Material).transparent);
    if (!found) return null;
    const structure = found.object.userData["structure"] as Structure;
    const { x, y, z } = found.point;
    const onTop = (structure === "enamel" || structure === "dentin") && y > 1;
    return { structure, x, z, onTop };
  }

  let pressed: { x: number; y: number } | null = null;
  let tool: { x: number; z: number } | null = null;
  let repeat = 0;
  const stopTool = () => {
    tool = null;
    window.clearInterval(repeat);
    controls.enabled = true;
  };
  const down = (event: PointerEvent) => {
    if (event.button !== 0) return;
    pressed = { x: event.clientX, y: event.clientY };
    const at = hit(event);
    if (at?.onTop && handlers.onToolStart(at.x, at.z)) {
      controls.enabled = false;
      tool = { x: at.x, z: at.z };
      // Holding still keeps cutting, as a running bur would.
      repeat = window.setInterval(() => tool && handlers.onToolMove(tool.x, tool.z), 90);
    }
  };
  const move = (event: PointerEvent) => {
    if (!tool) return;
    const at = hit(event);
    if (at?.onTop) tool = { x: at.x, z: at.z };
  };
  const up = (event: PointerEvent) => {
    const usedTool = tool !== null;
    stopTool();
    if (!usedTool && pressed) {
      if (Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) < 5) {
        const at = hit(event);
        if (at) handlers.onPick(at.structure, at.x, at.z, at.onTop);
      }
    }
    pressed = null;
  };
  // Capture, so that rotation is switched off before the controls see the same press.
  canvas.addEventListener("pointerdown", down, { capture: true });
  canvas.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", stopTool);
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
  resetView();

  return {
    update,
    resetView,
    rotate(yaw: number, pitch: number) {
      const offset = camera.position.clone().sub(controls.target);
      const spherical = new THREE.Spherical().setFromVector3(offset);
      spherical.theta += yaw;
      spherical.phi = Math.min(Math.PI - 0.05, Math.max(0.05, spherical.phi + pitch));
      camera.position.copy(controls.target).add(offset.setFromSpherical(spherical));
      controls.update();
      render();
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
      window.removeEventListener("pointercancel", stopTool);
      canvas.removeEventListener("webglcontextlost", lost);
      controls.dispose();
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        mesh.geometry?.dispose();
        (mesh.material as THREE.Material | undefined)?.dispose();
      });
      renderer.dispose();
      canvas.remove();
    },
  };
}
