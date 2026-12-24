import * as THREE from "three";
import { ball, free, rod, shapesOf } from "../shapes.ts";
import type { Gear } from "./index.ts";
import { poseOf } from "./pose.ts";

const WHITE = 0xf2f0ea, GREY = 0x8e98a6, DARK = 0x4d5663, YELLOW = 0xf0a92a;

/** A big friendly bird. On the ground it walks beside someone with its wings folded, and in the air it carries them by the shoulders. */
export function birdOf(body: THREE.Object3D): Gear {
  const pose = poseOf(body, (aim, side) => side((name, s) => {
    aim(`${name}Arm`, `${name}ForeArm`, s * 0.55, -1, 0.05);
    aim(`${name}ForeArm`, `${name}Hand`, s * 0.25, -1, 0.2);
    aim(`${name}UpLeg`, `${name}Leg`, s * 0.1, -1, s > 0 ? 0.25 : 0);
    aim(`${name}Leg`, `${name}Foot`, s * 0.03, -1, -0.4);
  }));
  const left = pose.at("LeftArm"), right = pose.at("RightArm"), up = Math.max(left.y, right.y) + 0.72, shapes = shapesOf();
  shapes.add(ball(0.34, 0.3, 0.66, 0, 0, 0), WHITE);
  // A grey back, over a white belly.
  shapes.add(ball(0.33, 0.24, 0.62, 0, 0.09, -0.05), GREY);
  shapes.add(ball(0.21, 0.2, 0.22, 0, 0.2, 0.62), WHITE);
  shapes.add(new THREE.ConeGeometry(0.07, 0.3, 8).rotateX(Math.PI / 2).translate(0, 0.16, 0.95), YELLOW);
  for (const s of [-1, 1]) shapes.add(ball(0.032, 0.032, 0.032, s * 0.13, 0.27, 0.76, 8), 0x15171a);
  // Tail feathers fan out behind.
  for (const s of [-2, -1, 0, 1, 2]) shapes.add(ball(0.09, 0.02, 0.34, 0, 0, -0.3).rotateY(s * 0.24).translate(0, 0.05, -0.55), s % 2 ? GREY : DARK);
  // Legs reach down to the shoulders, with toes that close around them.
  for (const to of [left, right]) {
    const foot = new THREE.Vector3(to.x, to.y + 0.06 - up, to.z + 0.02);
    shapes.add(rod(new THREE.Vector3(Math.sign(to.x) * 0.14, -0.2, 0.02), foot, 0.022), YELLOW);
    for (const a of [-0.8, 0, 0.8]) shapes.add(rod(foot, foot.clone().add(new THREE.Vector3(Math.sin(a) * 0.1, -0.06, Math.cos(a) * 0.1)), 0.015, 5), YELLOW);
    shapes.add(rod(foot, foot.clone().add(new THREE.Vector3(0, -0.06, -0.09)), 0.015, 5), YELLOW);
  }
  const bird = new THREE.Group(), holder = new THREE.Group();
  bird.add(shapes.mesh(12));
  // Each wing is hinged at the shoulder: a long near half and a darker tip.
  const wings = [-1, 1].map((s) => {
    const wing = shapesOf(), hinge = new THREE.Group();
    // Broad and rounded, with long feathers along the back edge and at the tip.
    wing.add(ball(0.55, 0.045, 0.4, s * 0.5, 0, 0.02, 14), GREY);
    wing.add(ball(0.46, 0.035, 0.3, s * 1.12, 0, -0.06, 12), GREY);
    for (let i = 0; i < 7; i++) wing.add(ball(0.085, 0.015, 0.3, 0, 0, -0.18).rotateY(-s * i * 0.05).translate(s * (0.18 + i * 0.18), -0.01, -0.22), i % 2 ? WHITE : GREY);
    for (let i = 0; i < 4; i++) wing.add(ball(0.24, 0.014, 0.07, s * 0.2, 0, 0).rotateY(s * (0.35 - i * 0.28)).translate(s * 1.42, -0.01, -0.1 + i * 0.04), DARK);
    // Turned along its own length first, so that it folds flat against the side.
    hinge.rotation.order = "YZX";
    hinge.position.set(s * 0.26, 0.14, 0.05);
    hinge.add(wing.mesh(12));
    bird.add(hinge);
    return { hinge, s };
  });
  const over = new THREE.Vector3(0, up, (left.z + right.z) / 2), beside = new THREE.Vector3(1.05, up - Math.min(left.y, right.y), 0.1);
  holder.add(bird);
  holder.visible = false;
  body.add(holder);
  const under = new THREE.Vector3(0, -0.3, -0.5);
  let beat = 0, step = 0;
  return {
    lean: 0.3,
    trail: { color: [0.96, 0.96, 0.94], big: 0.12, fast: 1.5, many: 0.12 },
    before: pose.before,
    after(open, worn, power, dt, { up: air, pace } = { up: 1, pace: 0 }) {
      const down = 1 - air;
      step += dt * (3 + 9 * pace);
      // Rising beats fast, and gliding forward slowly.
      beat += dt * (5 + 7 * Math.min(1.2, power));
      pose.after(open);
      holder.visible = worn > 0.02;
      bird.scale.setScalar(Math.max(0.01, worn));
      holder.position.lerpVectors(beside, over, air);
      bird.position.y = 0.03 * Math.sin(beat) * air + 0.07 * pace * down * Math.abs(Math.sin(step));
      bird.rotation.z = 0.09 * pace * down * Math.sin(step);
      for (const { hinge, s } of wings) {
        hinge.rotation.set(-1.25 * down, s * 1.66 * down, s * (0.12 + 0.55 * Math.sin(beat)) * air);
        hinge.scale.setScalar(1 - 0.4 * down);
        hinge.position.x = s * (0.26 + 0.03 * down);
      }
    },
    nozzles(each) { bird.updateWorldMatrix(true, false); const at = bird.localToWorld(under.clone()); each(at, new THREE.Vector3(0, -1, 0)); },
    dispose() { holder.removeFromParent(); free(holder); },
  };
}
