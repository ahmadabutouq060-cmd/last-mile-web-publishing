/**
 * A headset session for the full mouth: point at a tooth to select it, and hold a separate copy
 * of it to look around. The mirror, the explorer and the exercises are not offered in the headset.
 */
import * as THREE from "three";
import { createInputOwner } from "@/lib/interaction/input";

/** The model is in millimetres and a headset works in metres; shown four times life size. */
export const XR_SCALE = 0.004;

export type XrWords = { copy: string; remove: string; exit: string; hint: string };

type Options = {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** The teeth and soft tissues. */
  mouth: THREE.Group;
  crowns: () => THREE.Mesh[];
  /** A new, separate copy of a tooth, centred on its own origin, in model units. */
  makeCopy: (fdi: number) => THREE.Group;
  nameOf: (fdi: number) => string;
  onSelect: (fdi: number) => void;
  onEnd: () => void;
  words: XrWords;
};

function plate(text: string, width: number, height = 0.06) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * 2000);
  canvas.height = Math.round(height * 2000);
  const texture = new THREE.CanvasTexture(canvas);
  const write = (value: string) => {
    const pen = canvas.getContext("2d")!;
    pen.fillStyle = "#0f2a43";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.strokeStyle = "#2dd4bf";
    pen.lineWidth = 8;
    pen.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);
    pen.fillStyle = "#ffffff";
    pen.font = `600 ${Math.round(canvas.height * 0.4)}px sans-serif`;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText(value, canvas.width / 2, canvas.height / 2, canvas.width - 24);
    texture.needsUpdate = true;
  };
  write(text);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: texture }),
  );
  return { mesh, write };
}

const dispose = (object: THREE.Object3D) =>
  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    mesh.geometry?.dispose();
    const material = mesh.material as THREE.MeshBasicMaterial | undefined;
    material?.map?.dispose();
    material?.dispose();
  });

export async function startMouthXr(session: XRSession, options: Options) {
  const { renderer, scene, camera, mouth, words } = options;
  const owner = createInputOwner();
  const before = {
    background: scene.background,
    position: camera.position.clone(),
    quaternion: camera.quaternion.clone(),
    fov: camera.fov,
    near: camera.near,
    far: camera.far,
  };
  const extras = new THREE.Group();
  let selected: number | null = null;
  let copy: THREE.Group | null = null;
  let held: { by: string; controller: THREE.Object3D } | null = null;

  // The desktop view measures in millimetres; a headset measures in metres.
  camera.near = 0.05;
  camera.far = 30;
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType("local-floor");
  try {
    await renderer.xr.setSession(session);
  } catch (error) {
    camera.near = before.near;
    camera.far = before.far;
    renderer.xr.enabled = false;
    void session.end();
    throw error;
  }
  scene.background = new THREE.Color(0x0b1b2b);
  mouth.scale.setScalar(XR_SCALE);
  mouth.position.set(0, 1.25, -0.6);
  scene.add(extras);

  const title = plate(words.hint, 0.5);
  title.mesh.position.set(0, 1.52, -0.65);
  extras.add(title.mesh);
  const buttons: THREE.Mesh[] = [];
  const button = (text: string, x: number, run: () => void) => {
    const { mesh } = plate(text, 0.17);
    mesh.position.set(x, 0.98, -0.5);
    mesh.rotation.x = -0.45;
    mesh.userData["run"] = run;
    buttons.push(mesh);
    extras.add(mesh);
  };

  function highlight(fdi: number | null) {
    for (const crown of options.crowns()) {
      const material = crown.material as THREE.MeshStandardMaterial;
      material.emissive.set(crown.userData["fdi"] === fdi ? 0x0f766e : 0x000000);
      material.emissiveIntensity = 0.5;
    }
  }
  function release(by?: string) {
    if (!held || (by && held.by !== by)) return;
    if (copy) extras.attach(copy);
    owner.release(held.by);
    held = null;
  }
  function removeCopy() {
    release();
    if (!copy) return;
    copy.removeFromParent();
    dispose(copy);
    copy = null;
  }
  function addCopy(at = new THREE.Vector3(0.22, 1.2, -0.42)) {
    if (selected === null) return;
    removeCopy();
    copy = options.makeCopy(selected);
    copy.scale.setScalar(XR_SCALE * 1.5);
    copy.position.copy(at);
    extras.add(copy);
  }
  button(words.copy, -0.19, () => addCopy());
  button(words.remove, 0, removeCopy);
  button(words.exit, 0.19, () => void session.end());

  const raycaster = new THREE.Raycaster();
  const turn = new THREE.Matrix4();
  function aim(controller: THREE.Object3D) {
    controller.updateMatrixWorld();
    turn.identity().extractRotation(controller.matrixWorld);
    raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
    raycaster.ray.direction.set(0, 0, -1).applyMatrix4(turn);
    scene.updateMatrixWorld();
  }
  /** Press (trigger or hand pinch) selects; on the copy, pressing or gripping holds it. */
  function press(controller: THREE.Object3D, by: string, grip: boolean) {
    aim(controller);
    const pressed = raycaster.intersectObjects(buttons, false)[0];
    if (pressed && !grip) return (pressed.object.userData["run"] as () => void)();
    let onCopy = !!copy && raycaster.intersectObject(copy, true).length > 0;
    if (!onCopy) {
      const hit = raycaster.intersectObjects(options.crowns(), false)[0];
      if (!hit) return;
      selected = hit.object.userData["fdi"] as number;
      highlight(selected);
      title.write(options.nameOf(selected));
      options.onSelect(selected);
      if (!grip) return;
      addCopy(hit.point.clone().add(new THREE.Vector3(0, 0, 0.08)));
      onCopy = true;
    }
    if (onCopy && copy && owner.claim(by)) {
      controller.attach(copy);
      held = { by, controller };
    }
  }

  const controllers = [0, 1].map((i) => {
    const controller = renderer.xr.getController(i);
    const ray = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3(0, 0, -1.2),
      ]),
      new THREE.LineBasicMaterial({ color: 0x2dd4bf }),
    );
    controller.add(ray);
    const by = `xr:${i}`;
    const listeners = {
      selectstart: () => press(controller, by, false),
      selectend: () => release(by),
      squeezestart: () => press(controller, by, true),
      squeezeend: () => release(by),
      disconnected: () => release(by),
    } as const;
    for (const [type, listener] of Object.entries(listeners))
      controller.addEventListener(type as keyof typeof listeners, listener);
    const hand = renderer.xr.getHand(i);
    scene.add(controller, hand);
    return { controller, ray, hand, listeners };
  });
  const dot = new THREE.SphereGeometry(0.008, 10, 8);
  const skin = new THREE.MeshBasicMaterial({ color: 0x2dd4bf });

  const hidden = () => {
    if (session.visibilityState !== "visible") release();
  };
  session.addEventListener("visibilitychange", hidden);

  renderer.setAnimationLoop(() => {
    // With bare hands, the thumb and index tips are shown so that the pinch can be seen.
    for (const { hand } of controllers)
      for (const name of ["thumb-tip", "index-finger-tip"] as const) {
        const joint = hand.joints[name];
        if (joint && !joint.children.length) joint.add(new THREE.Mesh(dot, skin));
      }
    renderer.render(scene, camera);
  });

  function end() {
    session.removeEventListener("end", end);
    session.removeEventListener("visibilitychange", hidden);
    removeCopy();
    renderer.setAnimationLoop(null);
    for (const { controller, ray, hand, listeners } of controllers) {
      for (const [type, listener] of Object.entries(listeners))
        controller.removeEventListener(type as keyof typeof listeners, listener);
      controller.remove(ray);
      dispose(ray);
      for (const joint of Object.values(hand.joints)) joint?.clear();
      scene.remove(controller, hand);
    }
    dot.dispose();
    skin.dispose();
    scene.remove(extras);
    dispose(extras);
    highlight(null);
    renderer.xr.enabled = false;
    scene.background = before.background;
    mouth.scale.setScalar(1);
    mouth.position.set(0, 0, 0);
    camera.position.copy(before.position);
    camera.quaternion.copy(before.quaternion);
    camera.fov = before.fov;
    camera.zoom = 1;
    camera.near = before.near;
    camera.far = before.far;
    camera.updateProjectionMatrix();
    options.onEnd();
  }
  session.addEventListener("end", end);
}
