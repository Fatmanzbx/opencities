import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { clipper } from "../../../site/scripts/clip.mjs";

// The viewer is TypeScript, which Node reads by itself from 22.18.
const skip = !process.features.typescript && "needs Node 22.18 or later";
const block = (id, height, x, y, half) => [id, height, x - half, y - half, x + half, y - half, x + half, y + half, x - half, y + half];
const at = (x, y) => [y / 222640, x / 222640], place = { center: [0, 0], style: "city" };
const red = { id: "w1", name: "Red", by: "someone", sections: [{ outline: [at(-30, -30), at(30, -30), at(30, 30), at(-30, 30)], top: 40, wall: "#c02020", roofColor: "#c02020", windows: "none" }] };
// Four towers stand close around it, and one is far away.
const scene = { reach: 2000, buildings: [block("w1", 20, 0, 0, 30), block("w2", 300, 120, 0, 40), block("w3", 300, -120, 0, 40), block("w4", 300, 0, 120, 40), block("w5", 300, 0, -120, 40), block("w6", 80, 3000, 3000, 40)], stadiums: [], roads: [[8, -400, -70, 400, -70]], green: [], water: [], land: [], piers: [], islands: [] };
const edits = { buildings: { w1: red }, businesses: [] };

test("a contribution takes only its own neighborhood along", () => {
  const clip = clipper(place, scene, edits).building("w1");
  assert.equal(clip.scene.buildings.length, 5);
  assert.deepEqual(clip.at.map(Math.abs), [0, 0]);
  assert.equal(clipper(place, scene, edits).building("w99"), null);
});

test("the contributed building shows in its own color, even between towers", { skip }, async () => {
  const { still } = await import("../src/still.ts");
  const paper = { card: "#f6f2ea", ground: "#dad5ca", water: "#7fa6c4", green: "#b9c4a2", road: "#efeae1", back: "#eeeae1" };
  const png = await still(clipper(place, scene, edits).building("w1"), { width: 200, height: 150, paper });
  const { data } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  let count = 0;
  for (let i = 0; i < data.length; i += 3) if (data[i] > 60 && data[i] > data[i + 1] * 2) count++;
  assert.ok(count > 200 * 150 * 0.1, `${count} red pixels`);
});
