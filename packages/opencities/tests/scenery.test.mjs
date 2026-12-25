import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import test from "node:test";
import { sceneryStream } from "../src/engine/scenery.ts";

test("scenery pins a destination without releasing live trees, retries failed cells, and cleans up on close", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const near = "tree_0_0", far = "tree_10_0", pending = "tree_20_0";
  const calls = new Map(), removed = [];
  let cancelled = false;
  t.mock.method(globalThis, "fetch", async (url, { signal }) => {
    const key = url.slice(url.lastIndexOf("/") + 1, -4);
    const count = (calls.get(key) ?? 0) + 1;
    calls.set(key, count);
    if (key === pending) return new Promise((_, reject) => signal.addEventListener("abort", () => {
      cancelled = true;
      reject(signal.reason);
    }, { once: true }));
    if (key === far && count <= 3) return new Response(null, { status: 503 });
    const x = Number(key.split("_")[1]);
    return new Response(new Int16Array([800 * x + 2, -2, 100]));
  });
  const scenery = sceneryStream("/place", { made: "test", trees: { [near]: 6, [far]: 6, [pending]: 6 }, photos: null }, null, true,
    (rows) => () => removed.push(rows[0]), () => {});
  let wake = () => {};
  const until = (ready) => new Promise((resolve, reject) => {
    const deadline = setTimeout(() => reject(new Error("Scenery did not reach the expected state")), 3000);
    wake = () => { if (ready()) { clearTimeout(deadline); resolve(); } };
    wake();
  });
  try {
    const home = { x: 200, z: 200 }, elsewhere = { x: 4200, z: 200 };
    scenery.follow(home, home, 60);
    scenery.start(() => wake());
    await until(() => scenery.status().active.includes(near));
    const original = scenery.trees();
    assert.equal(scenery.trees(), original);
    assert.equal(scenery.treesReady(elsewhere.x, elsewhere.z), false);
    await setImmediate();
    for (const wait of [1000, 3000]) {
      assert.equal(scenery.treesFailed(elsewhere.x, elsewhere.z), false);
      t.mock.timers.tick(wait);
      await setImmediate();
    }
    assert.equal(scenery.treesFailed(elsewhere.x, elsewhere.z), true);
    assert.equal(calls.get(far), 3);
    assert.equal(scenery.trees(), original);
    assert.deepEqual(scenery.status().active, [near]);
    scenery.cancelTreesPrep();
    assert.deepEqual(scenery.status().failed, []);
    assert.equal(scenery.retry(), true);
    await setImmediate();
    assert.equal(calls.get(far), 3);
    assert.equal(scenery.treesReady(elsewhere.x, elsewhere.z), false);
    await until(() => scenery.status().active.includes(far));
    assert.equal(scenery.treesReady(elsewhere.x, elsewhere.z), true);
    assert.notEqual(scenery.trees(), original);
    scenery.cancelTreesPrep();
    scenery.cancelTreesPrep();
    assert.deepEqual(removed, [8002]);
    assert.equal(scenery.treesReady(8200, 200), false);
    await until(() => scenery.status().pending.includes(pending));
    await Promise.resolve();
    scenery.dispose();
    assert.equal(cancelled, true);
    assert.deepEqual(removed, [8002, 2]);
    assert.equal(scenery.trees().length, 0);
  } finally {
    scenery.dispose();
  }
});

test("aerial scenery requests tiny coverage and local tiles, reuses its atlas, and releases textures", async (t) => {
  const requests = [], draws = [], wide = new Map();
  let closed = 0, wake = () => {};
  globalThis.document = { createElement() { return { getContext: () => ({ drawImage: (_image, ...args) => draws.push(args) }) }; } };
  globalThis.createImageBitmap = async (blob) => {
    const size = (await blob.text()).includes("-first") ? 512 : 260;
    return { width: size, height: size, close() { closed++; } };
  };
  t.after(() => { delete globalThis.document; delete globalThis.createImageBitmap; });
  t.mock.method(globalThis, "fetch", async (url) => { requests.push(url); return new Response(url); });
  const scenery = sceneryStream("/place", { made: "test", trees: {}, photos: [8, 4, 8], detail: [64 * 128 + 64] }, [600, 1380, 3150], true,
    () => () => {}, (band, texture) => { if (texture) wide.set(band, texture); else wide.delete(band); });
  const untilLocal = () => new Promise((resolve, reject) => {
    const deadline = setTimeout(() => reject(new Error("Aerial tiles did not settle")), 3000);
    wake = () => {
      const status = scenery.status();
      if (!status.pending.length && status.active.some((key) => key.startsWith("photo_"))) {
        clearTimeout(deadline);
        resolve();
      }
    };
    wake();
  });
  try {
    const atlas = scenery.uniforms.uPhotoAtlas.value, lookup = scenery.uniforms.uPhotoLookup.value;
    let released = 0;
    atlas.addEventListener("dispose", () => released++);
    lookup.addEventListener("dispose", () => released++);
    scenery.follow({ x: 0, z: 0 }, { x: 0, z: 0 }, 60);
    scenery.start(() => wake());
    await untilLocal();
    const first = [...scenery.status().active];
    assert.equal(wide.size, 3);
    assert.ok(first.includes("photo_3_64_64"));
    assert.equal(first.filter(k => k.startsWith("photo_3_")).length, 1);
    assert.ok(first.length < 20);
    assert.ok(requests.every((url) => /-first\.webp$|\/scenery-test\/photo_\d+_\d+_\d+\.webp$/.test(url)));
    scenery.follow({ x: 2200, z: 2200 }, { x: 2200, z: 2200 }, 60);
    await untilLocal();
    assert.ok(first.some((key) => !scenery.status().active.includes(key)));
    assert.equal(scenery.uniforms.uPhotoAtlas.value, atlas);
    assert.equal(draws.length, closed);
    const version = atlas.version;
    scenery.restore();
    assert.ok(atlas.version > version);
    scenery.dispose();
    assert.equal(released, 2);
    assert.equal(wide.size, 0);
  } finally {
    if (scenery.status().active.length || scenery.status().pending.length) scenery.dispose();
  }
});
