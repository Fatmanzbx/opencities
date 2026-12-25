import assert from "node:assert/strict";
import test from "node:test";
import { aside } from "../src/engine/aside.ts";
import { leavesOf, treeGeometry } from "../src/engine/detail.ts";
import { PACE, pacer, raiseFor, snap, stick, strideOf, turned } from "../src/engine/explore/headset.ts";

const roam = (more) => ({ facing: 0, ahead: 0, side: 0, fast: false, lift: 0, step: [0, 0], ...more });
const near = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${a} is not ${b}`));

test("a stick near its middle is let go, and pushed all the way is 1", () => {
  assert.equal(stick(0.1), 0);
  assert.equal(stick(1), 1);
  assert.equal(stick(-1), -1);
  assert.equal(stick(undefined), 0);
});

test("the view turns once for each push of the stick, to the side it is pushed", () => {
  const turn = snap();
  assert.ok(turn(1) < 0);
  assert.equal(turn(1), 0);
  assert.equal(turn(0.5), 0);
  turn(0);
  assert.ok(turn(-1) > 0);
});

test("people go where they look, at a walking pace, and never faster on a diagonal", () => {
  near(strideOf(roam({ ahead: 1 }), false, 1), [0, -PACE.walk]);
  near(strideOf(roam({ ahead: 1, facing: Math.PI / 2 }), false, 1), [-PACE.walk, 0]);
  near(strideOf(roam({ side: 1 }), false, 1), [PACE.walk, 0]);
  near([Math.hypot(...strideOf(roam({ ahead: 1, side: 1 }), false, 1))], [PACE.walk]);
  near(strideOf(roam({ ahead: 1, fast: true }), true, 1), [0, -PACE.rush]);
});

test("real steps count one to one, turned the way the room stands", () => {
  near(strideOf(roam({ step: turned(0, -1, Math.PI / 2) }), false, 0.01), [-1, 0]);
});

test("someone who sits sees from standing height", () => {
  assert.ok(Math.abs(1.1 + raiseFor(1.1) - 1.65) < 1e-9);
  assert.equal(raiseFor(1.7), 0);
});

test("the haze comes closer only when the headset can't keep up, and stops at a limit", () => {
  const good = pacer(3200), slow = pacer(3200);
  let a = 0, b = 0;
  for (let i = 0; i < 5000; i++) { a = good(13.9, 13.9); b = slow(30, 13.9); }
  assert.equal(a, 3200);
  assert.equal(b, 1100);
});

test("shadow maps are never drawn from the eyes of someone with a headset", () => {
  const renderer = { xr: { enabled: true } };
  aside(renderer, () => assert.equal(renderer.xr.enabled, false));
  assert.equal(renderer.xr.enabled, true);
  assert.throws(() => aside(renderer, () => { throw new Error("lost"); }));
  assert.equal(renderer.xr.enabled, true);
});

test("a simple tree ends with a trunk, so a headset can add it and a screen leaves it out", () => {
  for (const conifer of [false, true]) {
    const g = treeGeometry(false, conifer), leaf = [...g.attributes.aLeaf.array], crown = leavesOf(g);
    assert.ok(crown > 0 && crown < leaf.length);
    assert.ok(leaf.slice(0, crown).every((v) => v === 1) && leaf.slice(crown).every((v) => v === 0));
  }
});
