import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { buildLight } from "../light.ts";

export type Clip = "idle" | "walk" | "run" | "jump";
const CLIPS: Clip[] = ["idle", "walk", "run", "jump"];
/** Seconds into the jump clip: leaving the ground, tucked at the top, feet down, and standing again. */
const OFF = 0.53, TOP = 0.83, DOWN = 1.1, UP = 1.85;
/** How long a somersault takes, in seconds. */
const SPIN = 0.75;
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
  // Somersaults turn around the hips, not the feet.
  const middle = new THREE.Group();
  middle.position.y = 0.9;
  body.position.y -= 0.9;
  middle.add(body);
  group.add(middle, dot, sky, sun, sun.target);
  const mixer = new THREE.AnimationMixer(body), actions = Object.fromEntries(CLIPS.map((c, i) => [c, mixer.clipAction(clips[i].animations[0])])) as Record<Clip, THREE.AnimationAction>;
  let now: Clip = "idle", landing = 0, spin = 0;
  actions.idle.play();
  const change = (clip: Clip) => {
    if (clip === now) return;
    const quick = clip === "jump" ? 0.08 : 0.2;
    actions[clip].reset().fadeIn(quick).play();
    actions[now].fadeOut(quick);
    now = clip;
  };
  return {
    group,
    play(clip: Clip, speed = 1) {
      // Someone who stands still after a jump straightens up first.
      if (clip === "idle" && landing > 0) return;
      landing = 0;
      actions[clip].timeScale = speed;
      change(clip);
    },
    /** In the air. `rise` goes from 1 at the start of a jump to 0 at the top, and `high` is how far below the ground is. */
    fly(rise: number, high: number) {
      landing = 0;
      change("jump");
      // The shadow stays on the ground, and shows where someone will land.
      dot.position.y = 0.04 - high;
      dot.scale.setScalar(1 + high / 12);
      actions.jump.timeScale = 0;
      actions.jump.time = rise > 0 ? TOP - (TOP - OFF) * Math.min(1, rise) : DOWN - (DOWN - TOP) * Math.min(1, high / 5);
    },
    land() { landing = (UP - DOWN) / 1.3; change("jump"); actions.jump.time = DOWN; actions.jump.timeScale = 1.3; },
    flip() { spin = SPIN; },
    step(dt: number, light: Light) {
      landing = Math.max(0, landing - dt);
      if (now !== "jump" || landing) { dot.position.y = 0.04; dot.scale.setScalar(1); }
      spin = Math.max(0, spin - dt);
      const t = 1 - spin / SPIN;
      middle.rotation.x = t * t * (3 - 2 * t) * Math.PI * 2;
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
