import * as THREE from "three";
import { free, shapesOf } from "../shapes.ts";
import type { Gear } from "./index.ts";
import { poseOf } from "./pose.ts";

const WOOD = 0x8a5a33, STRAW = 0xd9a441, BAND = 0x5b3a22;

/** A broomstick to sit on, with both hands on the handle. */
export function broomOf(body: THREE.Object3D): Gear {
  const pose = poseOf(body, (aim, side) => side((name, s) => {
    aim(`${name}UpLeg`, `${name}Leg`, s * 0.34, -0.42, 0.84);
    aim(`${name}Leg`, `${name}Foot`, s * 0.02, -0.8, -0.6);
    aim(`${name}Arm`, `${name}ForeArm`, s * 0.2, -0.8, 0.55);
    aim(`${name}ForeArm`, `${name}Hand`, -s * 0.42, -0.5, 0.75);
  }));
  const hip = pose.at("LeftUpLeg"), y = hip.y - 0.1, shapes = shapesOf();
  shapes.add(new THREE.CylinderGeometry(0.024, 0.028, 2.1, 8).rotateX(Math.PI / 2).translate(0, 0, 0.25), WOOD);
  shapes.add(new THREE.SphereGeometry(0.035, 8, 6).translate(0, 0, 1.3), WOOD);
  // The brush widens toward its end, with a few loose straws.
  shapes.add(new THREE.CylinderGeometry(0.19, 0.06, 0.62, 12, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -1.1), STRAW);
  shapes.add(new THREE.CylinderGeometry(0.065, 0.065, 0.07, 12).rotateX(Math.PI / 2).translate(0, 0, -0.8), BAND);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; shapes.add(new THREE.CylinderGeometry(0.008, 0.012, 0.5, 4).rotateX(-Math.PI / 2 + Math.sin(a) * 0.22).rotateY(Math.cos(a) * 0.22).translate(Math.cos(a) * 0.1, Math.sin(a) * 0.1, -1.25), STRAW); }
  const broom = new THREE.Group(), holder = new THREE.Group();
  broom.add(shapes.mesh(12, { side: THREE.DoubleSide }));
  holder.position.set(0, y, hip.z);
  holder.add(broom);
  holder.visible = false;
  body.add(holder);
  const end = new THREE.Vector3(0, 0, -1.4);
  let time = 0;
  return {
    lean: 0.28, glide: 0.12,
    trail: { color: [1, 0.86, 0.42], big: 0.1, fast: 2.5, many: 2 },
    before: pose.before,
    after(open, worn, _power, dt) {
      time += dt;
      pose.after(open);
      holder.visible = worn > 0.02;
      broom.scale.setScalar(Math.max(0.01, worn));
      broom.rotation.z = 0.02 * Math.sin(time * 3);
    },
    nozzles(each) { broom.updateWorldMatrix(true, false); const at = broom.localToWorld(end.clone()); each(at, at.clone().sub(broom.localToWorld(new THREE.Vector3())).normalize()); },
    dispose() { holder.removeFromParent(); free(holder); },
  };
}
