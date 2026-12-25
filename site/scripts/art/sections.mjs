// Turns a building described in sections into a .glb file for npm run landmark. The sections look the same up close.
// From far away, sections with thousands of small pieces are joined into larger ones, which hid the roofs of the Royal Castle in Warsaw. A model is simplified by distance instead, so it keeps its shape.
// Run with: node site/scripts/art/sections.mjs royal-castle castle.glb, then:
//   npm run landmark -- places/pl/warsaw castle.glb --building r64436 --at "$(node site/scripts/art/sections.mjs royal-castle --at)" ...
import { readFileSync, writeFileSync } from "node:fs";
import { groundFrom } from "../../../packages/opencities/src/builder/bridges.mjs";
import { applyEdits, flatten } from "../../../packages/opencities/src/engine/data.ts";
import { groundOf } from "../../../packages/opencities/src/engine/hills.ts";
import { partGeometry } from "../../../packages/opencities/src/engine/parts.ts";
import { glb, shape } from "./tools.mjs";

const [name, out] = process.argv.slice(2), { place, id, at, sections } = JSON.parse(readFileSync(new URL(`${name}.json`, import.meta.url), "utf8"));
if (out === "--at") { console.log(at.join(", ")); process.exit(); }
const read = (f) => JSON.parse(readFileSync(new URL(`../../../places/${place}/${f}.json`, import.meta.url), "utf8")), { center } = read("place"), { hills } = read("scene");
// Sections stand on the ground under their outline, and a model on the ground at its own spot, so the difference is taken away.
const { parts } = applyEdits({ buildings: [], parts: [] }, { buildings: { [id]: { id, name, sections } }, businesses: [] }, center), [east, north] = flatten(center)(at), foot = groundFrom(hills)([east, north]);
const s = shape(), all = partGeometry(parts, () => 0, groundOf(hills)), { position, aPaint } = all.attributes, corner = (i) => [position.getX(i) - east / 2, position.getY(i) - foot, position.getZ(i) + north / 2];
const line = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055), hex = (i) => `#${[aPaint.getX(i), aPaint.getY(i), aPaint.getZ(i)].map((v) => Math.round(line(v) * 255).toString(16).padStart(2, "0")).join("")}`;
let top = 0;
for (let i = 0; i < all.index.count; i += 3) { const t = [0, 1, 2].map((k) => all.index.getX(i + k)); s.tri(`paint ${hex(t[0])}`, ...t.map(corner)); top = Math.max(top, ...t.map((k) => corner(k)[1])); }
writeFileSync(out, glb(s));
console.log(`${name}: ${all.index.count / 3} triangles, ${top.toFixed(1)} m tall. Put it at ${at.join(", ")}`);
