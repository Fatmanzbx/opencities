import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { buildLight } from "../light.ts";
import { jetpackOf } from "./jetpack.ts";
import { jetsOf } from "./jets.ts";

export type Clip = "idle" | "run" | "jump";
const CLIPS: Clip[] = ["idle", "run", "jump"];
/** Seconds into the jump clip: leaving the ground, tucked at the top, feet down, and standing again. */
const OFF = 0.53, TOP = 0.83, DOWN = 1.1, UP = 1.85;
type Light = ReturnType<typeof buildLight>["uniforms"];

/** Puts a person's head on the skeleton of an outfit, so both move as one. */
function wear(outfit: THREE.Object3D, head: THREE.Object3D) {
  const skin = (o: THREE.Object3D) => { let found: THREE.SkinnedMesh | null = null; o.traverse((x) => { if (x instanceof THREE.SkinnedMesh) found = x; }); return found as THREE.SkinnedMesh | null; };
  const clothes = skin(outfit), face = skin(head);
  if (!clothes || !face) throw new Error("This avatar has no skeleton.");
  const bones = new Map(clothes.skeleton.bones.map((b) => [b.name, b]));
  clothes.parent!.add(face);
  face.bind(new THREE.Skeleton(face.skeleton.bones.map((b) => bones.get(b.name)!), face.skeleton.boneInverses), face.bindMatrix);
}

/** A person, about 1.7 meters tall. Every avatar has the same skeleton, so one set of movements fits all of them. A name such as "a+astronaut" puts person "a" in another outfit. */
export async function loadAvatar(folder: string, name: string, renderer: THREE.WebGLRenderer, lights: Light) {
  const loader = new GLTFLoader(), [person, outfit] = name.split("+");
  const [{ scene: body }, head, ...clips] = await Promise.all([loader.loadAsync(`${folder}/${outfit ? `outfits/${outfit}` : person}.glb`), outfit ? loader.loadAsync(`${folder}/heads/${person}.glb`) : null, ...CLIPS.map((c) => loader.loadAsync(`${folder}/clips/${c}.glb`))]);
  if (head) wear(body, head.scene);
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
  body.updateMatrixWorld(true);
  const jetpack = jetpackOf(body), jets = jetsOf(renderer, lights);
  body.position.y -= 0.9;
  middle.add(body);
  // Leaning into a turn comes after leaning forward.
  middle.rotation.order = "ZXY";
  owned.push(jetpack, jets);
  group.add(middle, dot, sky, sun, sun.target);
  const mixer = new THREE.AnimationMixer(body), actions = Object.fromEntries(CLIPS.map((c, i) => [c, mixer.clipAction(clips[i].animations[0])])) as Record<Clip, THREE.AnimationAction>;
  let now: Clip = "idle", landing = 0, left = 0, open = 0, tilt = 0, hovering = false, wearing = false, worn = 0, power = 0, burn = 0, nose = 0, tip = 0, lean = 0, bend = 0, bent = 0;
  actions.idle.play();
  const change = (clip: Clip) => {
    if (clip === now) return;
    const quick = clip === "jump" ? 0.08 : 0.2;
    actions[clip].reset().fadeIn(quick).play();
    actions[now].fadeOut(quick);
    now = clip;
  };
  return {
    group, jets: jets.points,
    /** `forward` leans the whole body, in radians. */
    play(clip: Clip, speed = 1, forward = 0) {
      bend = forward;
      // Someone who stands still after a jump straightens up first.
      if (clip === "idle" && landing > 0) return;
      landing = 0;
      actions[clip].timeScale = speed;
      change(clip);
    },
    /** In the air. `rise` goes from 1 at the start of a jump to 0 at the top, and `high` is how far below the ground is. */
    fly(rise: number, high: number) {
      bend = 0;
      landing = 0;
      change("jump");
      // The shadow stays on the ground, and shows where someone will land.
      dot.position.y = 0.04 - high;
      dot.scale.setScalar(Math.min(8, 1 + high / 12));
      actions.jump.timeScale = 0;
      actions.jump.time = rise > 0 ? TOP - (TOP - OFF) * Math.min(1, rise) : DOWN - (DOWN - TOP) * Math.min(1, high / 5);
    },
    land() { landing = (UP - DOWN) / 1.3; change("jump"); actions.jump.time = DOWN; actions.jump.timeScale = 1.3; },
    /** `on` while the jetpack holds someone up, and `pack` while they wear it. `turn` leans from -1 to 1, `ahead` is how fast they fly, up to 1, and `push` is how hard it burns. */
    hover(on: boolean, pack: boolean, turn: number, ahead: number, push: number) { hovering = on; wearing = pack; lean = turn; nose = ahead; power = push; },
    /** A somersault. Quick jumps add up to more turns. */
    flip() { left += Math.PI * 2; },
    step(dt: number, light: Light) {
      landing = Math.max(0, landing - dt);
      if (now !== "jump" || landing) { dot.position.y = 0.04; dot.scale.setScalar(1); }
      left = Math.max(0, left - dt * (4 + left * 1.2));
      open += (Number(hovering) - open) * Math.min(1, dt * 7);
      if (!hovering && open < 0.01) open = 0;
      worn += (Number(wearing) - worn) * Math.min(1, dt * 9);
      if (!wearing && worn < 0.01) worn = 0;
      burn += ((wearing ? power : 0) - burn) * Math.min(1, dt * 10);
      tip += (nose - tip) * Math.min(1, dt * 5);
      tilt += ((hovering ? lean : 0) - tilt) * Math.min(1, dt * 4);
      bent += (bend - bent) * Math.min(1, dt * 8);
      middle.rotation.x = -left + open * (0.06 + 0.8 * tip) + bent;
      middle.rotation.z = tilt * 0.6;
      jetpack.before();
      mixer.update(dt);
      jetpack.after(open, worn, burn, dt);
      jets.follow(group.position, dt);
      if (burn > 0.15 && worn > 0.5) jetpack.nozzles((at, way) => { for (let i = 0; i < (burn > 0.8 ? 2 : 1); i++) jets.puff(at, way, 0.34); });
      jets.step(dt, group.position, 0.04 - dot.position.y);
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
    dispose() { mixer.stopAllAction(); group.removeFromParent(); jets.points.removeFromParent(); owned.forEach((o) => o.dispose()); },
  };
}
