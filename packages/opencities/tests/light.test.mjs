import assert from "node:assert/strict";
import { test } from "node:test";
import { buildLight, HOURS } from "../src/engine/light.ts";

test("the light reaches each time of day, and shadows never cross the whole city", () => {
  for (const [name, { sun: [x, up, z] }] of Object.entries(HOURS)) assert.ok(up / Math.hypot(x, up, z) > 0.35, name);
  const { uniforms: u, set, settle } = buildLight(), day = u.uSun.value.clone();
  let turns = 0;
  const run = (steps, step) => { for (let i = 0; i < steps; i++) settle(step, 0, () => turns++); };
  run(5, 0.1);
  assert.equal(turns, 0);
  set("night");
  run(300, 0.1);
  assert.equal(turns, 1);
  assert.ok(u.uNight.value > 0.99);
  // One full step is enough, for people who turned motion off.
  set("afternoon");
  run(1, 1);
  assert.equal(turns, 2);
  assert.equal(u.uNight.value, 0);
  assert.ok(u.uSun.value.distanceTo(day) < 1e-6);
});
