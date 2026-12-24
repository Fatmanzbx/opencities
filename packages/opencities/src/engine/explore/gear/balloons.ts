import * as THREE from "three";
import { ball, free, rod, shapesOf } from "../shapes.ts";
import type { Gear } from "./index.ts";
import { poseOf } from "./pose.ts";

const COLORS = [0xe0483a, 0xf2b631, 0x3f8fd9, 0x52b36b, 0xd668b0, 0xf08a2c, 0x8b6fd6];
/** Where each balloon floats over the hand, in meters. */
const SPOTS: [number, number, number][] = [[0, 1.75, 0], [-0.34, 1.5, 0.1], [0.34, 1.52, -0.08], [-0.12, 1.42, -0.32], [0.14, 1.4, 0.32], [-0.3, 1.9, -0.18], [0.28, 1.92, 0.16]];

/** A bunch of balloons on strings, held up in one hand. */
export function balloonsOf(body: THREE.Object3D): Gear {
  const pose = poseOf(body, (aim, side) => {
    aim("LeftArm", "LeftForeArm", 0.22, 1, 0.08);
    aim("LeftForeArm", "LeftHand", -0.05, 1, 0.04);
    aim("RightArm", "RightForeArm", -0.35, -1, 0.1);
    side((name, s) => { aim(`${name}UpLeg`, `${name}Leg`, s * 0.1, -1, s > 0 ? 0.22 : -0.05); aim(`${name}Leg`, `${name}Foot`, s * 0.03, -1, -0.35); });
  });
  const hand = pose.at("LeftHand").add(new THREE.Vector3(0, 0.06, 0)), shapes = shapesOf(), zero = new THREE.Vector3();
  SPOTS.forEach(([x, y, z], i) => {
    shapes.add(ball(0.25, 0.3, 0.25, x, y, z, 14), COLORS[i]);
    // The knot under each one.
    shapes.add(new THREE.ConeGeometry(0.035, 0.06, 6).translate(x, y - 0.31, z), COLORS[i]);
    shapes.add(rod(zero, new THREE.Vector3(x, y - 0.33, z), 0.004, 4), 0xf3f1ea);
  });
  // The bunch turns around the hand, so it trails behind and sways.
  const bunch = new THREE.Group(), holder = new THREE.Group();
  bunch.add(shapes.mesh(12));
  holder.position.copy(hand);
  holder.add(bunch);
  holder.visible = false;
  body.add(holder);
  const palm = body.getObjectByName("LeftHand"), spot = new THREE.Vector3();
  let time = 0;
  return {
    lean: 0.12,
    before: pose.before,
    after(open, worn, power, dt, { pace } = { up: 1, pace: 0 }) {
      time += dt;
      // On the ground only the arm that holds them stays up, so the rest can run.
      pose.after(open, /^Left(Shoulder|Arm|ForeArm|Hand)/, worn);
      if (palm) holder.position.copy(body.worldToLocal(palm.getWorldPosition(spot))).y += 0.06;
      holder.visible = worn > 0.02;
      // They grow as they fill with air.
      bunch.scale.setScalar(Math.max(0.01, worn));
      bunch.rotation.set(-0.1 - 0.22 * Math.min(1, Math.max(power, pace)) + 0.05 * Math.sin(time * 1.7), 0, 0.07 * Math.sin(time * 1.1 + 1));
    },
    nozzles() {},
    dispose() { holder.removeFromParent(); free(holder); },
  };
}
