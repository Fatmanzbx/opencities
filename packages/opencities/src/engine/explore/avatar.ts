import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { buildLight } from "../light.ts";

export type Clip = "idle" | "walk" | "cheer";
const CLIPS: Clip[] = ["idle", "walk", "cheer"];
type Light = ReturnType<typeof buildLight>["uniforms"];

/** A person, about 1.7 meters tall. Every avatar has the same skeleton, so one set of movements fits all of them. */
export async function loadAvatar(folder: string, name: string) {
  const loader = new GLTFLoader();
  const [{ scene: body }, ...clips] = await Promise.all([loader.loadAsync(`${folder}/${name}.glb`), ...CLIPS.map((c) => loader.loadAsync(`${folder}/clips/${c}.glb`))]);
  const group = new THREE.Group(), sky = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight(), owned: { dispose: () => void }[] = [];
  body.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const old = o.material as THREE.MeshStandardMaterial;
    // The city works in screen colors, so the picture is used as it is.
    if (old.map) { old.map.colorSpace = THREE.NoColorSpace; old.map.needsUpdate = true; owned.push(old.map); }
    o.material = new THREE.MeshLambertMaterial({ map: old.map });
    o.frustumCulled = false;
    o.renderOrder = 12;
    owned.push(o.material, o.geometry);
    old.dispose();
  });
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.42, 24).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ vertexShader: "varying vec2 v; void main() { v = position.xz / 0.42; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: "varying vec2 v; void main() { gl_FragColor = vec4(0.05, 0.06, 0.1, 0.5 * smoothstep(1.0, 0.1, length(v))); }", transparent: true, depthWrite: false }));
  dot.position.y = 0.04;
  dot.renderOrder = 11;
  owned.push(dot.geometry, dot.material);
  // Only the avatar uses these lights. The city has its own.
  group.add(body, dot, sky, sun, sun.target);
  const mixer = new THREE.AnimationMixer(body), actions = Object.fromEntries(CLIPS.map((c, i) => [c, mixer.clipAction(clips[i].animations[0])])) as Record<Clip, THREE.AnimationAction>;
  let now: Clip = "idle";
  actions.idle.play();
  return {
    group,
    play(clip: Clip, speed = 1) {
      actions[clip].timeScale = speed;
      if (clip === now) return;
      actions[clip].reset().fadeIn(0.2).play();
      actions[now].fadeOut(0.2);
      now = clip;
    },
    step(dt: number, light: Light) {
      mixer.update(dt);
      const n = light.uNight.value, s = light.uShade.value, b = light.uBeam.value;
      sky.color.setRGB(s.x * 0.68 + n * 0.3, s.y * 0.71 + n * 0.24, s.z * 0.77 + n * 0.12);
      // After dark, the light from streets and shops comes from below.
      sky.groundColor.setRGB(s.x * 0.44 + n * 0.45, s.y * 0.45 + n * 0.32, s.z * 0.48 + n * 0.2);
      sky.intensity = Math.PI;
      sun.color.setRGB(b.x, b.y, b.z);
      sun.intensity = Math.PI * 0.32;
      // The lights turn with the person, so undo that.
      sun.position.copy(light.uSun.value).applyAxisAngle(new THREE.Vector3(0, 1, 0), -group.rotation.y);
    },
    dispose() { mixer.stopAllAction(); group.removeFromParent(); owned.forEach((o) => o.dispose()); },
  };
}
