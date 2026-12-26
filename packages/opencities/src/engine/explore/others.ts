import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { addTraveler } from "../beside.ts";
import type { buildLight } from "../light.ts";
import { loadAvatar } from "./avatar.ts";
import { aboveHead, bubbleOf, labelOf } from "./bubble.ts";
import { isGear, isRide, type PaintName, type Way } from "./kit.ts";
import { loadRide, type Ride } from "./rides/index.ts";
import { nearestOf, type Step, trackOf } from "./track.ts";

/** Another person in the city, in the scene's meters. */
export type Other = Step & { way: Way; coat: PaintName };
type Avatar = Awaited<ReturnType<typeof loadAvatar>>;
/** `body` is what is seen of them, once it has loaded. */
type One = { avatar: string; now: Other; track: ReturnType<typeof trackOf>; far: number; bubble: ReturnType<typeof bubbleOf>; label: ReturnType<typeof labelOf>; body: Avatar | null; ride: Ride | null; /** What the ride is, or is becoming. */ riding: string; wanted: boolean; coming: boolean; grown: number; air: boolean; tries: number };

/** How many people are drawn, how far away, in meters, and how many of them in cars. */
const MOST = 12, REACH = 400, CARS = 4;

/** The files of people, each read once. Everybody gets a copy that shares the shapes and pictures. */
export function shelfOf() {
  const loader = new GLTFLoader(), files = new Map<string, Promise<GLTF>>();
  let closed = false;
  const free = (g: GLTF) => g.scene.traverse((o) => { if (!(o instanceof THREE.Mesh)) return; o.geometry.dispose(); const m = o.material as THREE.MeshStandardMaterial; m.map?.dispose(); m.dispose(); });
  return {
    async get(url: string) {
      let file = files.get(url);
      if (!file) { file = loader.loadAsync(url); files.set(url, file); file.then((g) => { if (closed) free(g); }, () => files.delete(url)); }
      const { scene, animations } = await file;
      return { scene: clone(scene), animations };
    },
    dispose() { closed = true; for (const f of files.values()) f.then(free, () => {}); files.clear(); },
  };
}

/** The other people who are here right now. They walk through each other and through you. */
export function othersOf({ scene, light, renderer, ground, folder, car }: { scene: THREE.Scene; light: ReturnType<typeof buildLight>["uniforms"]; renderer: THREE.WebGLRenderer; ground: (x: number, z: number) => number; /** Where the avatars are, and the car's file. */ folder: string; car: string }) {
  const all = new Map<string, One>(), shelf = shelfOf(), head = new THREE.Vector3();
  let gone = false, since = 1;
  const strip = (o: One) => { o.wanted = false; o.body?.dispose(); o.body = null; o.ride?.dispose(); o.ride = null; o.riding = ""; o.grown = 0; o.label.sprite.visible = false; };
  const here = (o: One) => !gone && o.wanted;
  /** Brings in the person, one at a time, so a crowd never holds up the picture. */
  let queue = Promise.resolve();
  const dress = (o: One) => {
    if (o.body || o.coming || o.tries > 2) return;
    o.coming = true;
    queue = queue.then(async () => {
      if (!here(o)) return;
      const made = await loadAvatar(folder, o.avatar, renderer, light, shelf);
      if (!here(o)) return made.dispose();
      o.body = made;
      made.group.scale.setScalar(0.01);
      addTraveler(scene, made.group, made.jets);
      await new Promise((r) => setTimeout(r, 30));
    }).catch(() => { o.tries++; }).finally(() => { o.coming = false; });
  };
  /** What they ride. Until it is there, they are seen on foot. */
  const saddle = (o: One) => {
    const { way, coat } = o.now, want = isRide(way) ? (way === "coupe" ? `${way} ${coat}` : way) : "";
    if (want === o.riding) return;
    o.riding = want;
    o.ride?.dispose(); o.ride = null;
    if (!isRide(way)) return;
    loadRide(way, coat, car, renderer, light).then((made) => {
      if (!here(o) || o.riding !== want) return made.dispose();
      o.ride = made;
      addTraveler(scene, made.group, made.jets);
    }, () => {});
  };
  return {
    /** Someone moved, or arrived. */
    set(id: string, avatar: string, step: Other, name = "", now = performance.now() / 1000) {
      const had = all.get(id);
      if (had) { had.now = step; had.track.add(step, now); return; }
      const bubble = bubbleOf(), label = labelOf();
      label.name(name);
      addTraveler(scene, bubble.sprite, label.sprite);
      all.set(id, { avatar, now: step, track: trackOf(step, now), far: Infinity, bubble, label, body: null, ride: null, riding: "", wanted: false, coming: false, grown: 0, air: false, tries: 0 });
      since = 1;
    },
    say(id: string, emoji: string) { const o = all.get(id); if (o?.body) o.bubble.say(emoji); },
    remove(id: string) { const o = all.get(id); if (!o) return; all.delete(id); strip(o); o.bubble.dispose(); o.label.dispose(); },
    clear() { for (const id of [...all.keys()]) this.remove(id); },
    /** `me` is where the person at this screen is, and `boost` makes up for the light when they are in the car. */
    step(dt: number, me: THREE.Vector3, eye: THREE.Vector3, boost: number, now = performance.now() / 1000) {
      if (!all.size) return;
      since += dt;
      if (since > 0.5) {
        since = 0;
        for (const o of all.values()) o.far = Math.hypot(o.now.x - me.x, o.now.y - me.y, o.now.z - me.z);
        const near = new Set(nearestOf([...all.values()].map((o) => ({ who: o, far: o.far, shown: o.wanted, car: o.now.way === "coupe" })), MOST, REACH, CARS));
        for (const o of all.values()) if (near.has(o)) { o.wanted = true; dress(o); } else if (o.wanted) strip(o);
      }
      for (const o of all.values()) {
        const { body } = o;
        if (!body) continue;
        saddle(o);
        const p = o.track.at(now), high = p.air ? Math.max(0, p.y - ground(p.x, p.z)) : 0, { way } = o.now, { ride } = o, turning = Math.max(-1, Math.min(1, p.turning / 1.1));
        o.grown = Math.min(1, o.grown + dt * 4);
        const size = Math.max(0.01, o.grown);
        body.sit(ride?.sit ?? null);
        body.group.visible = !ride || Boolean(ride.seat);
        if (ride) {
          ride.pose(dt, { x: p.x, y: p.y, z: p.z, heading: p.turn, speed: p.ahead, wheel: p.hover ? turning * 0.4 : turning * 0.6, slope: 0, high, air: p.air, hovering: p.hover, boost: false, rising: p.rising });
          ride.group.scale.setScalar(size);
          if (ride.seat) { ride.group.updateMatrixWorld(true); ride.seat.getWorldPosition(body.group.position); ride.seat.getWorldQuaternion(body.group.quaternion); }
        } else {
          body.group.position.set(p.x, p.y, p.z);
          body.group.rotation.set(0, p.turn, 0);
          body.wear(isGear(way) ? way : "jetpack");
          const fast = p.speed > 30;
          body.hover(p.hover, isGear(way) || p.hover, -turning, Math.min(1, p.speed / 85), p.hover ? 0.7 + 0.3 * Math.min(1, p.speed / 85) : 0);
          if (p.air) body.fly(p.hover ? 0 : p.rising / 25, high);
          else if (o.air) body.land();
          else if (p.speed > 0.6) body.play("run", fast ? 1.8 : Math.max(0.5, Math.min(1.1, p.speed / 14)), fast ? 0.16 : -0.1);
          else body.play("idle");
        }
        o.air = p.air;
        body.group.scale.setScalar(size);
        body.bright(boost);
        body.step(dt);
        // Nobody blocks the view of someone standing in the same spot.
        const close = eye.distanceTo(head.set(p.x, p.y + 1.2, p.z)) < 1.2;
        if (close) body.group.visible = false;
        if (ride) ride.group.visible = eye.distanceTo(head) > 3;
        head.set(p.x, p.y + aboveHead(way), p.z);
        // From far away, names would only cover the city.
        const off = eye.distanceTo(head);
        head.y += o.label.step(head, eye, off > 1.5 && off < 150);
        o.bubble.step(dt, head, eye);
      }
    },
    dispose() { gone = true; this.clear(); shelf.dispose(); },
  };
}
