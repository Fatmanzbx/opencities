import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { GEAR, isGear, isRide, RIDES, WAYS } from "../src/engine/explore/kit.ts";
import { gearOf } from "../src/engine/explore/gear/index.ts";
import { poseOf } from "../src/engine/explore/gear/pose.ts";
import { duck } from "../src/engine/explore/rides/duck.ts";
import { saucer } from "../src/engine/explore/rides/saucer.ts";
import { tub } from "../src/engine/explore/rides/tub.ts";

/** A stick figure with the bones the avatars have, facing +z, with its left on +x. */
function figure() {
  const body = new THREE.Group(), bone = (name, parent, x, y, z) => { const b = new THREE.Bone(); b.name = name; b.position.set(x, y, z); parent.add(b); return b; };
  const hips = bone("Hips", body, 0, 0.95, 0), spine = bone("Spine01", hips, 0, 0.2, 0);
  bone("Head", spine, 0, 0.45, 0);
  for (const [name, s] of [["Left", 1], ["Right", -1]]) {
    bone(`${name}Hand`, bone(`${name}ForeArm`, bone(`${name}Arm`, spine, s * 0.18, 0.3, 0), s * 0.26, 0, 0), s * 0.25, 0, 0);
    bone(`${name}Foot`, bone(`${name}Leg`, bone(`${name}UpLeg`, hips, s * 0.1, -0.05, 0), 0, -0.42, 0), 0, -0.42, 0);
  }
  body.updateMatrixWorld(true);
  return body;
}
const triangles = (o) => { let n = 0; o.traverse((m) => { if (m.isMesh) n += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3; }); return n; };

test("every way to get around is on foot, a ride or flying gear, and only one of them", () => {
  assert.equal(new Set(WAYS).size, 1 + RIDES.length + GEAR.length);
  assert.ok(!isRide("walk") && !isGear("walk"));
  for (const r of RIDES) assert.ok(isRide(r) && !isGear(r), r);
  for (const g of GEAR) assert.ok(isGear(g) && !isRide(g), g);
});

test("every flying gear can be worn, shown, hidden and thrown away", () => {
  for (const name of GEAR) {
    const body = figure(), bones = [], count = () => { let n = 0; body.traverse(() => n++); return n; }, bare = count();
    body.traverse((o) => { if (o.isBone) bones.push(o); });
    const rest = bones.map((b) => b.quaternion.clone()), gear = gearOf(name, body);
    // Making it leaves the body as it was.
    bones.forEach((b, i) => assert.ok(b.quaternion.angleTo(rest[i]) < 1e-6, `${name} moved ${b.name}`));
    for (const [open, worn] of [[1, 1], [0.5, 0.5], [0, 0]]) { gear.before(); gear.after(open, worn, 1, 0.016); }
    // On the ground it is seen, and stays above the ground.
    gear.before(); gear.after(gear.glide === undefined ? 0 : 1, 1, 0, 0.016, { up: 0, pace: 1 });
    body.updateMatrixWorld(true);
    const box = new THREE.Box3();
    let seen = false;
    body.traverse((o) => { let on = o.isMesh; for (let p = o; p; p = p.parent) on &&= p.visible; if (on) { seen = true; box.expandByObject(o); } });
    assert.ok(seen, `${name} is gone on the ground`);
    assert.ok(box.min.y + (gear.glide ?? 0) > -0.05, `${name} sinks ${box.min.y.toFixed(2)} m into the ground`);
    gear.before();
    bones.forEach((b, i) => assert.ok(b.quaternion.angleTo(rest[i]) < 1e-6, `${name} left ${b.name} bent`));
    let puffs = 0;
    gear.nozzles((at, way) => { puffs++; assert.ok([at.x, at.y, at.z, way.x, way.y, way.z].every(Number.isFinite), `${name} has a trail from nowhere`); });
    assert.ok(name === "balloons" || puffs > 0, `${name} leaves nothing behind`);
    // Light enough that nobody notices it being made.
    assert.ok(triangles(body) < 12000, `${name} has ${triangles(body)} triangles`);
    gear.dispose();
    assert.equal(count(), bare, `${name} stays on after it is taken off`);
  }
});

test("a pose points the bones where it says, and lets go again", () => {
  const body = figure(), pose = poseOf(body, (aim) => aim("LeftArm", "LeftForeArm", 0, 1, 0));
  pose.before(); pose.after(1);
  body.updateMatrixWorld(true);
  const from = body.getObjectByName("LeftArm").getWorldPosition(new THREE.Vector3()), to = body.getObjectByName("LeftForeArm").getWorldPosition(new THREE.Vector3());
  assert.ok(to.y - from.y > 0.25 && Math.abs(to.x - from.x) < 0.01, "the arm points up");
  assert.ok(pose.at("LeftHand").y > 1.8, "and the hand is over the head");
  pose.before(); pose.after(0);
  body.updateMatrixWorld(true);
  assert.ok(Math.abs(body.getObjectByName("LeftForeArm").getWorldPosition(new THREE.Vector3()).y - from.y) < 0.01);
});

test("every ride made of shapes has a seat, a shadow and a light body", () => {
  for (const [name, make] of [["duck", duck], ["tub", tub], ["saucer", saucer]]) {
    const d = make();
    assert.ok(["cross", "astride", "bench"].includes(d.sit), name);
    assert.ok(d.seat.every(Number.isFinite) && d.shadow.every((v) => v > 1 && v < 5), name);
    // No longer than the car, which is what it collides as, and not much wider.
    const box = new THREE.Box3().setFromObject(d.body), size = box.getSize(new THREE.Vector3());
    assert.ok(size.x < 3.1 && size.z < 4.9, `${name} is ${size.x.toFixed(1)} by ${size.z.toFixed(1)} m`);
    assert.ok(triangles(d.body) < 16000, `${name} has ${triangles(d.body)} triangles`);
    // Its own movements run without a screen.
    let blown = 0;
    for (let i = 0; i < 30; i++) d.move?.(0.016, i * 0.016, { x: 0, y: 0, z: 0, heading: 0, speed: 20, wheel: 0, slope: 0, high: 3, air: true, hovering: true, boost: false, rising: 0 }, () => blown++, false);
    assert.ok(Number.isFinite(d.sway?.(1, { speed: 20, air: false, hovering: false }) ?? 0), name);
    assert.ok(name === "saucer" || blown > 0, `${name} leaves nothing behind`);
  }
});
