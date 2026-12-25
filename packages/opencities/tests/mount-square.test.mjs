import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { buildCity } from "../src/engine/build.ts";
import { STYLES } from "../src/engine/styles.ts";

globalThis.matchMedia = () => ({ matches: false });
globalThis.innerWidth = 1200;

const ring = (x, y, side) => [x, y, x + side, y, x + side, y + side, x, y + side];
const rows = {
  b: [[4, "w1", 42, ...ring(0, 0, 100)]],
  p: [[30, 0, 0, 0, 0, 0, "#804030", "", 50, "w2", ...ring(160, 0, 40)]],
  t: [[28, 0, 1, 6, 0, 0, "", "#735b48", 100_012, "w3", ...ring(220, 0, 20)]],
};
const spot = { key: "test", box: [0, 0, 300, 160], high: 28, d: [0], o: [0] };
const shapeBytes = g => [g.index, ...Object.values(g.attributes)].reduce((sum, a) => sum + a.array.byteLength, 0);
const observeDisposal = object => {
  let count = 0;
  object.addEventListener("dispose", () => count++);
  return () => count;
};
const tileMeshes = (city, before) => city.scene.children.filter(child => !before.includes(child));

async function cityOf(t, { hills, stream = true, stadiums = [] } = {}) {
  const data = {
    reach: 4000, buildings: [], stadiums, roads: [], green: [], water: [], land: [], piers: [], islands: [],
    decks: [[10, 60, 100, 40, 200, 100, 40]], posts: [[100, 100, 40, 0, 10]], hills,
  };
  const city = await buildCity(data, STYLES.city, { base: "", photos: null, stream }, async () => {});
  t.after(city.dispose);
  return city;
}

// Enough of a renderer for the terrain painter. The city uses real Three geometry and scene objects.
const renderer = {
  xr: { enabled: false },
  capabilities: { maxTextureSize: 1024, getMaxAnisotropy: () => 1 },
  getRenderTarget: () => null,
  getClearColor: color => color,
  getClearAlpha: () => 0,
  setRenderTarget() {},
  setClearColor() {},
  clear() {},
  render() {},
};

test("mounts the same flat pieces as the square steps and counts compact geometry once despite shadows", async t => {
  const city = await cityOf(t), old = await cityOf(t), before = [...city.scene.children];
  const square = city.mountSquare(spot, rows, true);
  for (const step of old.square(spot, rows, false)) step();
  const meshes = tileMeshes(city, before), solids = meshes.filter(mesh => mesh.renderOrder === 10);
  assert.equal(solids.length, 3);
  assert.equal(meshes.length, 6);
  assert.equal(square.bytes, solids.reduce((sum, mesh) => sum + shapeBytes(mesh.geometry), 0));
  assert.ok(solids.every(mesh => mesh.geometry.attributes.aTurn && mesh.geometry.index.array instanceof Uint16Array));
  assert.deepEqual(city.pieces().map(p => p.corners()), old.pieces().map(p => p.corners()));

  const geometries = [...new Set(meshes.map(m => m.geometry))].map(observeDisposal);
  const materials = meshes.map(m => observeDisposal(m.material));
  square.dispose();
  square.dispose();
  assert.deepEqual(city.scene.children, before);
  assert.deepEqual(city.pieces(), []);
  city.settle(10);
  assert.deepEqual(geometries.map(count => count()), [1, 1, 1]);
  assert.ok(materials.every(count => count() === 1));
});

test("unloads settled geometry without disposing paint used by another square", async t => {
  const city = await cityOf(t), before = [...city.scene.children];
  const first = city.mountSquare(spot, rows, true);
  const second = city.mountSquare({ ...spot, key: "second" }, rows, false);
  const solids = tileMeshes(city, before).filter(mesh => mesh.renderOrder === 10);
  const fading = observeDisposal(solids[0].material);
  const shared = observeDisposal(solids[3].material);
  city.settle(10);
  assert.equal(fading(), 1);
  assert.equal(solids[0].material, solids[3].material);
  first.dispose();
  assert.equal(shared(), 0);
  assert.equal(city.pieces().length, 3);
  second.dispose();
  assert.equal(shared(), 0);
  assert.deepEqual(city.scene.children, before);
});

test("rolls back scene.add throwing after it attaches a square mesh", async t => {
  const city = await cityOf(t), before = [...city.scene.children], add = city.scene.add;
  const attached = [], geometryDisposals = new Map(), materials = new Map();
  city.scene.add = function (mesh) {
    if (!geometryDisposals.has(mesh.geometry)) geometryDisposals.set(mesh.geometry, observeDisposal(mesh.geometry));
    materials.set(mesh, observeDisposal(mesh.material));
    attached.push(mesh);
    add.call(this, mesh);
    if (attached.length === 3) throw new Error("attach failed");
    return this;
  };
  try {
    assert.throws(() => city.mountSquare(spot, rows, true), /attach failed/);
  } finally {
    city.scene.add = add;
  }
  assert.equal(attached.length, 3);
  assert.ok(attached.every(mesh => mesh.parent === null));
  assert.deepEqual(city.scene.children, before);
  assert.deepEqual(city.pieces(), []);
  assert.ok([...geometryDisposals.values()].every(count => count() === 1));
  city.settle(10);
  assert.ok([...materials.values()].every(count => count() === 1));
  const again = city.mountSquare(spot, rows, true);
  assert.equal(city.pieces().length, 3);
  again.dispose();
});

test("publishes no pieces when preparing a later mesh throws", async t => {
  const city = await cityOf(t);
  const badRows = { ...rows, k: { get w2() { throw new Error("shape failed"); } } };
  const before = [...city.scene.children], add = city.scene.add;
  const calls = [];
  city.scene.add = function (...children) {
    calls.push(children);
    return add.apply(this, children);
  };
  try {
    assert.throws(() => city.mountSquare(spot, badRows, false), /shape failed/);
  } finally {
    city.scene.add = add;
  }
  assert.deepEqual(calls, []);
  assert.deepEqual(city.scene.children, before);
  assert.deepEqual(city.pieces(), []);
});

test("keeps terrain during unload and rebuilds only live square geometry on restore", async t => {
  const hills = { half: 1000, across: 2, steps: [100, 0, 0, 0] };
  const city = await cityOf(t, { hills }), before = [...city.scene.children], terrain = before.find(mesh => mesh.material?.defines?.HILLS && mesh.renderOrder === 5);
  assert.ok(terrain);
  const terrainDisposals = observeDisposal(terrain.geometry);
  const gone = city.mountSquare(spot, rows, false), oldMeshes = tileMeshes(city, before);
  const oldGeometry = oldMeshes.map(mesh => mesh.geometry);
  assert.equal(oldMeshes.length, 3);
  assert.equal(oldGeometry[0].boundingBox.min.y, 10);
  gone.dispose();

  const square = city.mountSquare(spot, rows, true);
  const live = tileMeshes(city, before), beforeRestore = live.map(mesh => mesh.geometry);
  for (const g of beforeRestore) {
    for (const attribute of [g.index, ...Object.values(g.attributes)]) attribute.onUploadCallback();
  }
  assert.ok(city.pieces().every(piece => piece.corners().length > 0));
  city.restore(renderer, () => {});
  assert.ok(live.every((mesh, i) => mesh.geometry !== beforeRestore[i]));
  assert.ok(oldMeshes.every((mesh, i) => mesh.geometry === oldGeometry[i]));
  assert.equal(square.bytes, live.reduce((sum, mesh) => sum + shapeBytes(mesh.geometry), 0));
  const disposals = live.map(mesh => observeDisposal(mesh.geometry));
  city.dispose();
  square.dispose();
  assert.ok(disposals.every(count => count() === 1));
  assert.equal(terrainDisposals(), 1);
  assert.deepEqual(city.pieces(), []);
});

test("enables the small rooftop units away from the center only for streamed squares", async t => {
  const legacy = await cityOf(t, { stream: false }), city = await cityOf(t);
  const distant = { b: [[4, "w1", 42, ...ring(4800, 0, 100)]], p: [], t: [] };
  const distantSpot = { key: "distant", box: [4800, 0, 4900, 100], high: 30 };
  for (const step of legacy.square(distantSpot, distant, false)) step();
  const square = city.mountSquare(distantSpot, distant, false);
  assert.ok(city.pieces()[0].corners().length > legacy.pieces()[0].corners().length);
  square.dispose();
});


test("unloads standalone model meshes and keeps the current detail swap after they return", async t => {
  const city = await cityOf(t), before = [...city.scene.children];
  const model = { id: "w5", foot: 0, corners: [0, 0, 0, 50, 100, 0, 0, 0, 100], faces: [["#666666", "stone", 0, 1, 2]] };
  const withModel = { b: [], p: [], t: [], m: [[17, model]] };
  const modelSpot = { key: "model", box: spot.box, high: 10 };
  const first = city.mountSquare(modelSpot, withModel, false);
  const [solid, shadow] = tileMeshes(city, before);
  assert.equal(solid.material.defines.MODEL, 1);
  assert.equal(solid.geometry, shadow.geometry);
  assert.equal(first.bytes, shapeBytes(solid.geometry));
  city.closeUp.swap(17, true);
  assert.equal(solid.visible, false);

  const count = observeDisposal(solid.geometry);
  first.dispose();
  assert.equal(count(), 1);
  assert.deepEqual(city.scene.children, before);
  assert.deepEqual(city.pieces(), []);

  const second = city.mountSquare(modelSpot, withModel, false);
  const [back] = tileMeshes(city, before);
  assert.equal(back.visible, false);
  city.closeUp.swap(17, false);
  assert.equal(back.visible, true);
  assert.equal(solid.visible, false);
  second.dispose();
  city.closeUp.swap(17, true);
  assert.equal(back.visible, true);
});

test("first steps remain standing when a square leaves", async t => {
  const city = await cityOf(t, { stadiums: [[21, ...ring(0, 200, 100)]] });
  for (const step of city.first()) step();
  assert.equal(city.pieces().length, 1);
  const before = [...city.scene.children], firstRoof = city.pieces()[0].corners();

  const square = city.mountSquare(spot, rows, false);
  assert.equal(city.pieces().length, 4);
  square.dispose();
  assert.deepEqual(city.scene.children, before);
  assert.equal(city.pieces().length, 1);
  assert.deepEqual(city.pieces()[0].corners(), firstRoof);
});
