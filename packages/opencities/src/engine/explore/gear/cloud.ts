import * as THREE from "three";
import { ball, free, shapesOf } from "../shapes.ts";
import type { Gear } from "./index.ts";
import { poseOf } from "./pose.ts";

const WHITE = 0xf7f8fa, SHADE = 0xdfe5ee;
/** The puffs that make up the cloud: where each is, and how big. */
const PUFFS: [number, number, number, number][] = [[0, 0, 0, 0.46], [0.42, -0.02, 0.12, 0.36], [-0.44, -0.03, 0.08, 0.37], [0.14, -0.02, 0.44, 0.34], [-0.2, -0.03, 0.4, 0.3], [0.2, -0.03, -0.42, 0.36], [-0.24, -0.02, -0.38, 0.34], [0.66, -0.07, -0.16, 0.24], [-0.68, -0.07, -0.2, 0.25], [0, -0.06, -0.72, 0.26]];

/** A small cloud to stand on, arms crossed. */
export function cloudOf(body: THREE.Object3D): Gear {
  const pose = poseOf(body, (aim, side) => side((name, s) => {
    aim(`${name}Arm`, `${name}ForeArm`, s * 0.38, -0.9, 0.32);
    aim(`${name}ForeArm`, `${name}Hand`, -s * 1, 0.12, 0.3);
    aim(`${name}UpLeg`, `${name}Leg`, s * 0.16, -1, 0.04);
    aim(`${name}Leg`, `${name}Foot`, s * 0.02, -1, -0.04);
  }));
  const shapes = shapesOf();
  for (const [x, y, z, r] of PUFFS) { shapes.add(ball(r, r * 0.62, r, x, y, z, 12), WHITE); shapes.add(ball(r * 0.9, r * 0.3, r * 0.9, x, y - r * 0.36, z, 10), SHADE); }
  const cloud = new THREE.Group(), holder = new THREE.Group();
  cloud.add(shapes.mesh(12));
  holder.position.set(0, -0.14, 0);
  holder.add(cloud);
  holder.visible = false;
  body.add(holder);
  const back = [new THREE.Vector3(-0.3, -0.05, -0.75), new THREE.Vector3(0.3, -0.05, -0.75)];
  let time = 0;
  return {
    lean: 0.1, glide: 0.52,
    trail: { color: [0.97, 0.98, 1], big: 0.5, fast: 1.2, many: 0.6 },
    before: pose.before,
    after(open, worn, _power, dt) {
      time += dt;
      pose.after(open);
      holder.visible = worn > 0.02;
      const puff = 1 + 0.04 * Math.sin(time * 2.3);
      cloud.scale.set(Math.max(0.01, worn) * puff, Math.max(0.01, worn) / puff, Math.max(0.01, worn) * puff);
    },
    nozzles(each) { cloud.updateWorldMatrix(true, false); for (const b of back) { const at = cloud.localToWorld(b.clone()); each(at, at.clone().sub(cloud.localToWorld(new THREE.Vector3(b.x, b.y, 0))).normalize()); } },
    dispose() { holder.removeFromParent(); free(holder); },
  };
}
