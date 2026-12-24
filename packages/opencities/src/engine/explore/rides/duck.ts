import * as THREE from "three";
import { ball, shapesOf } from "../shapes.ts";
import type { Design } from "./base.ts";

const YELLOW = 0xf7cf2e, DEEP = 0xe9b81f, ORANGE = 0xf08a24;

/** A giant rubber duck. It waddles along the road and bobs in the air. */
export function duck(): Design {
  const shapes = shapesOf(), body = new THREE.Group();
  shapes.add(ball(0.92, 0.72, 1.4, 0, 0.74, -0.1, 22), YELLOW);
  // The chest is fuller in front, and the tail turns up behind.
  shapes.add(ball(0.78, 0.62, 0.7, 0, 0.82, 0.72, 18), YELLOW);
  shapes.add(new THREE.ConeGeometry(0.42, 0.85, 14).rotateX(-0.95).translate(0, 1.2, -1.42), YELLOW);
  for (const s of [-1, 1]) shapes.add(ball(0.2, 0.42, 0.78, s * 0.86, 0.86, -0.22, 14).rotateX(0.12), DEEP);
  shapes.add(ball(0.56, 0.54, 0.56, 0, 1.78, 0.98, 20), YELLOW);
  shapes.add(ball(0.3, 0.1, 0.34, 0, 1.68, 1.56, 14), ORANGE);
  shapes.add(ball(0.24, 0.07, 0.26, 0, 1.6, 1.52, 12), 0xd8731b);
  for (const s of [-1, 1]) { shapes.add(ball(0.09, 0.1, 0.07, s * 0.3, 1.92, 1.42, 10), 0x16181b); shapes.add(ball(0.03, 0.03, 0.03, s * 0.31, 1.96, 1.48, 6), 0xffffff); }
  body.add(shapes.mesh(10));
  return {
    body, float: 0, bob: 0, lean: 1.2, sit: "astride", seat: [0, 0.7, -0.3], shadow: [2.3, 3.6],
    sway: (time, { speed, air, hovering }) => (air ? (hovering ? 0.05 * Math.sin(time * 2.4) : 0) : Math.min(1, Math.abs(speed) / 12) * 0.075 * Math.sin(time * (6 + Math.min(8, Math.abs(speed) * 0.2)))),
    move(_dt, _time, { hovering, boost }, blow, burst) {
      if (hovering || burst) for (const x of [-0.5, 0.5]) for (const z of [0.6, -0.9]) blow(x, 0.15, z, x * 0.2, -1, 0, burst ? 1.1 : 0.7, 13);
      if (boost) for (const x of [-0.3, 0.3]) blow(x, 0.5, -1.6, 0, 0, -1, 0.5, 13);
    },
  };
}
