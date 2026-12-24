import * as THREE from "three";
import type { buildLight } from "../../light.ts";
import type { Seat } from "../avatar.ts";
import { jetsOf } from "../jets.ts";
import { free } from "../shapes.ts";

type Light = ReturnType<typeof buildLight>["uniforms"];
/** What the one who drives tells a ride each step. It is what the car is told. */
export type Going = { x: number; y: number; z: number; heading: number; speed: number; wheel: number; slope: number; high: number; air: boolean; hovering: boolean; boost: boolean; rising: number };
/** Lets something out of a spot on the ride, in meters from its middle on the road, toward a direction. */
export type Blow = (x: number, y: number, z: number, dx: number, dy: number, dz: number, big: number, speed: number) => void;
export type Design = {
  /** Everything that is seen, standing on the road at its middle, facing +z. */
  body: THREE.Object3D;
  /** How high it floats over the road, how far it bobs, and how far it leans into a turn. */
  float: number; bob: number; lean: number;
  /** How the person sits, and where their feet would be if they stood up from there. */
  sit: Seat; seat: [x: number, y: number, z: number];
  /** The size of the shadow on the road. */
  shadow: [wide: number, long: number];
  trail?: [number, number, number];
  /** Its own movements, and what it leaves behind. `burst` is on for a moment after each jump. */
  move?(dt: number, time: number, going: Going, blow: Blow, burst: boolean): void;
  /** Extra tilt, such as a waddle, in radians. */
  sway?(time: number, going: Going): number;
};

/** Something to ride that is made of simple shapes. The avatar's own lights fall on it, because the person sits on it in the open. */
export function rideOf(renderer: THREE.WebGLRenderer, light: Light, d: Design) {
  const group = new THREE.Group(), pivot = new THREE.Group(), root = new THREE.Group(), seat = new THREE.Group(), jets = jetsOf(renderer, light, d.trail), MID = 0.6;
  // It rolls around its middle, not the road.
  root.position.y = -MID; pivot.rotation.order = "YXZ";
  seat.position.set(...d.seat);
  root.add(d.body, seat); pivot.add(root);
  const patch = new THREE.Mesh(new THREE.PlaneGeometry(d.shadow[0], d.shadow[1]).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: "varying vec2 v; void main() { v = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: "varying vec2 v; void main() { gl_FragColor = vec4(0.03, 0.04, 0.06, 0.5 * (1.0 - smoothstep(0.3, 1.0, length(v)))); }" }));
  patch.renderOrder = 11;
  group.add(pivot, patch);
  const from = new THREE.Vector3(), way = new THREE.Vector3(), turned = new THREE.Quaternion();
  const blow: Blow = (x, y, z, dx, dy, dz, big, speed) => { root.getWorldQuaternion(turned); jets.puff(root.localToWorld(from.set(x, y, z)), way.set(dx, dy, dz).applyQuaternion(turned), big, speed); };
  let time = 0, left = 0, lean = 0, nose = 0, dip = 0, burst = 0;
  return {
    group, jets: jets.points, sit: d.sit,
    /** Where the person is, for whoever places them. */
    seat,
    /** Every jump after the first rolls it all the way over. */
    jump(roll: number) { burst = 0.4; if (roll) left += Math.PI * 2 * roll; },
    land(speed: number) { dip = Math.min(0.2, speed * 0.005); },
    pose(dt: number, going: Going) {
      const { x, y, z, heading, speed, wheel, slope, high, air, hovering, rising } = going;
      time += dt;
      group.position.set(x, y, z);
      group.rotation.y = heading;
      left -= Math.sign(left) * Math.min(Math.abs(left), dt * (4.5 + Math.abs(left) * 0.9));
      lean += ((air ? -wheel * (hovering ? 1 : 0.7) : THREE.MathUtils.clamp(wheel * speed * 0.004, -0.09, 0.09)) * d.lean - lean) * Math.min(1, dt * 6);
      nose += ((air ? THREE.MathUtils.clamp(-rising * 0.009, -0.25, 0.2) : -slope) - nose) * Math.min(1, dt * (air ? 4 : 14));
      dip *= Math.exp(-dt * 7);
      burst = Math.max(0, burst - dt);
      pivot.position.y = MID + d.float + d.bob * Math.sin(time * 2.1) - dip;
      pivot.rotation.set(nose, 0, lean + left + (d.sway?.(time, going) ?? 0));
      patch.position.y = 0.03 - high;
      patch.rotation.x = air ? 0 : -slope;
      patch.scale.setScalar(Math.min(4, 1 + (high + d.float) / 20));
      group.updateMatrixWorld(true);
      jets.follow(group.position, dt);
      d.move?.(dt, time, going, blow, burst > 0);
      jets.step(dt, group.position, high);
    },
    dispose() { group.removeFromParent(); jets.dispose(); free(group); },
  };
}
