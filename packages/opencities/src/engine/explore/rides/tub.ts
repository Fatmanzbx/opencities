import * as THREE from "three";
import { ball, shapesOf } from "../shapes.ts";
import type { Design } from "./base.ts";

const WHITE = 0xf4f4f1, BRASS = 0xcfa349, FOAM = 0xfbfdff, WATER = 0x9fd3e8;
/** The wall of the tub from the inside of the floor, over the rolled rim, to the underside: how far out, and how high. */
const WALL: [number, number][] = [[0, 0.3], [0.5, 0.31], [0.66, 0.42], [0.74, 0.7], [0.78, 0.98], [0.82, 1.02], [0.87, 1.0], [0.87, 0.95], [0.82, 0.72], [0.72, 0.4], [0.55, 0.24], [0, 0.2]];

/** A claw-foot bathtub full of foam. It floats just over the road and leaves bubbles. */
export function tub(): Design {
  const shapes = shapesOf(), body = new THREE.Group();
  shapes.add(new THREE.LatheGeometry(WALL.map(([r, y]) => new THREE.Vector2(r, y)), 28).scale(1, 1, 1.65), WHITE);
  for (const x of [-0.5, 0.5]) for (const z of [-0.85, 0.85]) { shapes.add(new THREE.CylinderGeometry(0.07, 0.045, 0.2, 8).translate(x, 0.14, z), BRASS); shapes.add(ball(0.085, 0.05, 0.11, x, 0.04, z + Math.sign(z) * 0.03, 8), BRASS); }
  // Taps stand at the back, with a spout over the water.
  shapes.add(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 8).translate(0, 1.2, -1.36), BRASS);
  shapes.add(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 8).rotateX(Math.PI / 2).translate(0, 1.4, -1.22), BRASS);
  for (const x of [-0.2, 0.2]) { shapes.add(new THREE.CylinderGeometry(0.025, 0.025, 0.2, 6).translate(x, 1.1, -1.36), BRASS); shapes.add(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 10).translate(x, 1.21, -1.36), BRASS); }
  shapes.add(new THREE.CylinderGeometry(0.73, 0.73, 0.03, 26).scale(1, 1, 1.65).translate(0, 0.86, 0), WATER);
  // Foam: mounds of it, higher toward the back.
  for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.12 + 0.52 * ((i * 0.618) % 1), big = 0.16 + 0.12 * ((i * 0.37) % 1); shapes.add(ball(big, big * 0.8, big, Math.cos(a) * r, 0.9 + ((i * 0.29) % 1) * 0.07, Math.sin(a) * r * 1.65 - 0.1, 8), FOAM); }
  body.add(shapes.mesh(10, { side: THREE.DoubleSide }));
  return {
    body, float: 0.3, bob: 0.05, lean: 1.2, sit: "bench", seat: [0, -0.08, -0.55], shadow: [2.2, 3.4], trail: [0.86, 0.95, 1],
    sway: (time, { air }) => (air ? 0.03 * Math.sin(time * 1.9) : 0.015 * Math.sin(time * 1.9)),
    move(_dt, _time, { speed, hovering, boost }, blow, burst) {
      // Bubbles spill over the back, and more of them the faster it goes.
      if (Math.random() < Math.min(1, 0.08 + Math.abs(speed) * 0.02) || hovering || burst) blow((Math.random() - 0.5) * 1.2, 1.05, -1.2, 0, 0.5, -0.6, 0.22 + Math.random() * 0.25, burst || boost ? 5 : 2);
      if (hovering || burst) for (const x of [-0.45, 0.45]) for (const z of [-0.8, 0.8]) blow(x, 0.1, z, 0, -1, 0, 0.5, 6);
    },
  };
}
