import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import sharp from "sharp";
import { checkNear } from "../src/check.mjs";
import { readGlb, surfaceOf } from "../src/builder/glb.mjs";
import { addLandmark } from "../src/builder/landmark.mjs";
import { readNear } from "../src/engine/near.ts";

/** A brick box, 20 by 10 meters and 30 tall, with a pictured panel on its south side. */
async function boxGlb(change = {}) {
  const position = [], normal = [], uv = [], V = (x, y, z) => [x * 10, y * 30, z * 5];
  for (const [n, a, b] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]]]) for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { const p = [0, 1, 2].map((j) => n[j] + a[j] * s + b[j] * t); position.push(...V(p[0], (p[1] + 1) / 2, p[2])); normal.push(...n); uv.push(0, 0); }
  const panel = [[-1, 0.5], [1, 0.5], [1, 0.7], [-1, 0.5], [1, 0.7], [-1, 0.7]].flatMap(([x, y]) => V(x * 0.5, y, 1.01)), panelUv = [0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0], png = await sharp({ create: { width: 64, height: 64, channels: 3, background: "#ff0000" } }).png().toBuffer();
  const chunks = [], views = [], put = (b) => { views.push({ buffer: 0, byteOffset: chunks.reduce((n, c) => n + c.length, 0), byteLength: b.length }); chunks.push(b, Buffer.alloc((4 - (b.length % 4)) % 4)); return views.length - 1; }, floats = (l) => put(Buffer.from(new Float32Array(l).buffer)), of = (bufferView, count, type) => ({ bufferView, componentType: 5126, count, type });
  const g = { asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, material: 0 }, { attributes: { POSITION: 2, TEXCOORD_0: 3 }, material: 1 }] }], materials: [{ name: "Red Brick", pbrMetallicRoughness: { baseColorFactor: [0.4, 0.1, 0.05, 1] } }, { name: "Sign", pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }], textures: [{ source: 0 }],
    accessors: [of(floats(position), 30, "VEC3"), of(floats(normal), 30, "VEC3"), of(floats(panel), 6, "VEC3"), of(floats(panelUv), 6, "VEC2")], images: [{ bufferView: put(png), mimeType: "image/png" }], bufferViews: views, ...change };
  const bin = Buffer.concat(chunks), json = Buffer.from(JSON.stringify({ ...g, buffers: [{ byteLength: bin.length }] }).padEnd(4)), pad = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]), u = (...n) => { const b = Buffer.alloc(n.length * 4); n.forEach((v, i) => b.writeUInt32LE(v, i * 4)); return b; };
  return Buffer.concat([u(0x46546c67, 2, 28 + pad.length + bin.length, pad.length, 0x4e4f534a), pad, u(bin.length, 0x4e4942), bin]);
}
function town() {
  const folder = mkdtempSync(join(tmpdir(), "town-")), block = (id, x) => [id, 40, x, 0, x + 40, 0, x + 40, 20, x, 20];
  writeFileSync(join(folder, "place.json"), JSON.stringify({ id: "us/town", center: [41, -87], sources: [] }));
  writeFileSync(join(folder, "scene.json"), JSON.stringify({ reach: 1000, buildings: [block("w1", 0), block("w2", 100), block("w3", 200)], parts: [[20, 0, 0, 0, 0, 0, "", "", 1, "w2", 100, 0, 120, 0, 120, 20]] }));
  writeFileSync(join(folder, "facts.json"), JSON.stringify({ w2: { height: 30 } }));
  return folder;
}
const about = { building: "w2", name: "Example Tower", by: "someone", source: "https://github.com/someone/tower", license: "MIT", scale: 1, turn: 0 };

test("one command puts a model on the map, light far away and detailed up close", async () => {
  const folder = town(), glb = join(folder, "tower.glb"), said = [];
  writeFileSync(glb, await boxGlb());
  await addLandmark(folder, glb, about, (m) => said.push(m));
  const scene = JSON.parse(readFileSync(join(folder, "scene.json"))), read = (f) => readFileSync(join(folder, "near", f)), [m] = scene.models;
  assert.deepEqual(scene.buildings.map((b) => b[0]), ["w1", "w3"]);
  assert.deepEqual([scene.gone, scene.parts], [[1], []], "the other buildings keep their look");
  assert.deepEqual([m.name, m.near], ["example-tower", [600, 50]], "it stands in the middle of its block");
  assert.match(said[0], /20 by 10 meters, and 30 meters tall/);
  assert.deepEqual(checkNear(["example-tower"], ["example-tower.bin", "example-tower-small.bin"], read), []);
  const raw = gunzipSync(read("example-tower.bin")), n = readNear(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)), kinds = new Set(Array.from({ length: n.head.corners }, (_, i) => n.place[i * 4 + 3]));
  assert.deepEqual([...kinds].sort(), [11, 2], "brick, and a picture that doesn't glow");
  assert.equal(JSON.parse(readFileSync(join(folder, "place.json"))).sources[0].url, about.source);
  // Running it again replaces the model instead of adding another.
  await addLandmark(folder, glb, { ...about, turn: 90 });
  assert.equal(JSON.parse(readFileSync(join(folder, "scene.json"))).models.length, 1);
});
test("a model never hides behind a building someone already shaped", async () => {
  const folder = town(), glb = join(folder, "tower.glb");
  writeFileSync(glb, await boxGlb());
  mkdirSync(join(folder, "buildings"));
  writeFileSync(join(folder, "buildings/w2.json"), JSON.stringify({ sections: [{}] }));
  await assert.rejects(addLandmark(folder, glb, about), /already shaped/);
  await assert.rejects(addLandmark(folder, glb, { ...about, building: "w9" }), /isn't on this map/);
  await assert.rejects(addLandmark(folder, glb, { ...about, license: undefined }), /--license/);
});
test("a stadium's model takes the place of the plain bowl under it", async () => {
  const folder = town(), glb = join(folder, "tower.glb"), file = join(folder, "scene.json"), bowl = (x) => [26, x, -40, x + 100, -40, x + 100, 60, x, 60], read = () => JSON.parse(readFileSync(file));
  writeFileSync(glb, await boxGlb());
  writeFileSync(file, JSON.stringify({ ...read(), stadiums: [bowl(60), bowl(400)] }));
  await addLandmark(folder, glb, about);
  assert.deepEqual(read().stadiums, [bowl(400)], "the stadium elsewhere stays");
});
test("files that can't be read say what to do", async () => {
  await assert.rejects(readGlb(Buffer.from("this is a text file, not a model")), /glTF Binary/);
  await assert.rejects(readGlb(await boxGlb({ extensionsRequired: ["KHR_draco_mesh_compression"] })), /without compression/);
});
test("materials become surfaces by name", () => {
  assert.deepEqual([{ name: "Window glass" }, { name: "Gold leaf" }, { name: "Slate" }, {}].map(surfaceOf), [8, 6, 3, 7]);
});
