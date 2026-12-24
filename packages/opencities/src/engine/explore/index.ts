import * as THREE from "three";
import type { buildCity } from "../build.ts";
import type { Deck } from "../hills.ts";
import { pick, type Solid } from "../pick.ts";
import { loadAvatar } from "./avatar.ts";
import { worldOf } from "./collide.ts";
import { roofsOf } from "./roofs.ts";
import { FALL, JUMPS, launch } from "./jump.ts";
import { streetNear } from "./street-near.ts";
import { streetsOf } from "./streets.ts";

type Setting = { city: ReturnType<typeof buildCity>; solids: Solid[]; decks: Deck[]; green: number[][]; roads: [width: number, ...line: number[]][]; reach: number };
/** Where someone starts, in the scene's meters. */
export type Start = { x: number; z: number; facing: number; /** Stands right there, instead of beside the nearest street. */ exact?: boolean };
const RADIUS = 0.35, TALL = 1.8, WALK = 10, RUN = 28;

/** Someone in the city, seen from behind. */
export async function explorer({ city, solids, decks, green, roads, reach }: Setting, folder: string, name: string, start: Start) {
  const avatar = await loadAvatar(folder, name), world = worldOf(solids, city.ground, decks, roofsOf(city.shapes()));
  const at = new THREE.Vector3(start.x, 0, start.z), held = new Set<string>(), eye = new THREE.Vector3(), aim = new THREE.Vector3(), ray = new THREE.Ray();
  let yaw = start.facing, pitch = 0.12, turn = 0, away = 4.6, rising = 0, air = false, above = 0, jumps = 0, from = 0, speed = 1, sideways = 0, forward = 0;
  /** Puts the person beside the nearest street or on the nearest bridge, never inside a building. */
  const go = (px: number, pz: number, exact = false) => {
    const side = exact ? null : streetNear(roads, decks, px, pz), facing = yaw;
    if (side) { at.set(side.x, side.y ?? world.ground(side.x, side.z), side.z); yaw = Math.cos(side.along - facing) < 0 ? side.along + Math.PI : side.along; }
    else at.set(px, world.ground(px, pz), pz);
    world.push(at, RADIUS, TALL);
    // Looking down the street, whichever way is closer to where they looked before.
    pitch = 0.12; turn = yaw + Math.PI; away = 4.6; rising = 0; above = 0; air = false;
  };
  go(start.x, start.z, start.exact);
  avatar.group.position.copy(at);
  city.scene.add(avatar.group);
  const streets = streetsOf(city.scene, roads, green, city.ground, city.skin, city.spots);

  return {
    at, held, go,
    /** Where the person looks: 0 is north, and it grows toward the west. */
    facing: () => yaw,
    /** A thumb stick, from -1 to 1 each way. */
    push(x: number, y: number) { sideways = x; forward = y; },
    /** Again and again without landing, higher each time. */
    jump() {
      if (!air) { from = at.y; jumps = 0; }
      if (jumps >= JUMPS) return;
      jumps++;
      rising = speed = launch(at.y - from, jumps);
      air = true;
      if (jumps > 1) avatar.flip();
    },
    look(dx: number, dy: number) { yaw -= dx * 0.005; pitch = Math.max(-0.5, Math.min(1.2, pitch + dy * 0.004)); },
    /** Moves the person one step, and puts the camera behind them. */
    step(dt: number, camera: THREE.PerspectiveCamera) {
      const ahead = Number(held.has("up")) - Number(held.has("down")) + forward, side = Number(held.has("right")) - Number(held.has("left")) + sideways, going = Math.hypot(ahead, side) > 0.15, fast = held.has("fast") || Math.hypot(sideways, forward) > 0.92 ? RUN : WALK;
      if (going) {
        const way = Math.atan2(-Math.sin(yaw) * ahead + Math.cos(yaw) * side, -Math.cos(yaw) * ahead - Math.sin(yaw) * side), off = Math.atan2(Math.sin(way - turn), Math.cos(way - turn));
        turn += off * Math.min(1, dt * 12);
        // Small steps, so nobody runs through a wall when the computer is slow.
        const n = Math.ceil((fast * dt) / 0.25);
        for (let i = 0; i < n; i++) { at.x += (Math.sin(way) * fast * dt) / n; at.z += (Math.cos(way) * fast * dt) / n; world.push(at, RADIUS, TALL); }
        at.x = Math.max(-reach, Math.min(reach, at.x)); at.z = Math.max(-reach, Math.min(reach, at.z));
      }
      const floor = world.floor(at.x, at.y, at.z);
      // Small drops, such as a slope, are walked down instead of fallen.
      if (!air && at.y > floor + 0.5) { air = true; from = at.y; jumps = 0; speed = 1; }
      if (air) { rising -= FALL * dt; at.y += rising * dt; if (rising <= 0 && at.y <= floor) { at.y = floor; air = false; if (!going) avatar.land(); } } else at.y = floor;
      if (!air) rising = 0;
      if (air) avatar.fly(rising / speed, at.y - floor);
      else if (going) avatar.play(fast === RUN ? "run" : "walk", fast === RUN ? 1.5 : 2.4);
      else avatar.play("idle");
      avatar.group.position.copy(at);
      avatar.group.rotation.y = turn;
      avatar.step(dt, city.light);
      streets.follow(at.x, at.z);

      aim.set(at.x, at.y + 1.5, at.z);
      // High up, the camera moves back and looks down a little, to show the city.
      above += (Math.min(3, Math.max(0, at.y - floor) / 25) - above) * Math.min(1, dt * 5);
      const far = 4.6 + 5 * Math.sqrt(above), down = Math.min(1.2, pitch + above * 0.12);
      const back = new THREE.Vector3(Math.sin(yaw) * Math.cos(down), Math.sin(down), Math.cos(yaw) * Math.cos(down));
      ray.set(aim, back);
      const wall = pick(ray, world.between(at.x, at.z, at.x + back.x * (far + 0.5), at.z + back.z * (far + 0.5))), hit = new THREE.Vector3();
      let room = far;
      if (wall) { const d = distanceTo(ray, wall); if (d < room + 0.4) room = Math.max(0.8, d - 0.4); }
      // In quickly, so a wall never fills the view, and out slowly.
      away += (room - away) * Math.min(1, dt * (room < away ? 30 : 3));
      // With no room behind, the person would fill the view.
      avatar.group.visible = away > 1.5;
      eye.copy(aim).addScaledVector(back, away);
      eye.y = Math.max(eye.y, city.ground(eye.x, eye.z) + 0.3);
      camera.position.copy(eye);
      // High up nothing is close, and distant buildings would flicker.
      camera.near = Math.max(0.3, (away - 5) * 0.5);
      camera.updateProjectionMatrix();
      camera.lookAt(hit.copy(aim));
      camera.updateMatrixWorld();
      return aim;
    },
    leave() { avatar.dispose(); streets.dispose(); },
  };
}

/** How far along a ray a building's nearest wall is. */
function distanceTo(ray: THREE.Ray, s: Solid) {
  const { origin: o, direction: d } = ray;
  let near = Infinity;
  s.ring.forEach((a, i) => {
    const b = s.ring[(i + 1) % s.ring.length], ex = b.x - a.x, ez = a.y - b.y, det = d.x * ez - d.z * ex;
    if (Math.abs(det) < 1e-9) return;
    const wx = a.x - o.x, wz = -a.y - o.z, k = (wx * ez - wz * ex) / det, along = (wx * d.z - wz * d.x) / det;
    if (k > 0 && along >= 0 && along <= 1) near = Math.min(near, k);
  });
  return near;
}
