// How high above the sea a map's zero is, for the maps whose ground heights don't say.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { insideOf, boxOf } from "./geo.mjs";
import { worldHeights } from "./ground.mjs";

const pairs = (f) => Array.from({ length: f.length / 2 }, (_, i) => [f[i * 2], f[i * 2 + 1]]);
const middle = (list) => list.sort((a, b) => a - b)[list.length >> 1];
const within = (rings) => { const all = (rings ?? []).map((f) => { const r = pairs(f); return [boxOf(r), insideOf(r)]; }); return (q) => all.some(([b, on]) => q[0] >= b[0] && q[0] <= b[2] && q[1] >= b[1] && q[1] <= b[3] && on(q)); };

/** A zero this close to the sea is the sea. The rest is noise in the heights. */
const SEA = 5;

/** How high a map's zero is, in meters, from real heights on a square grid, row by row from the northwest. A flat map lies at the middle height of its land. A map with hills lies where its own heights fit the real ones best. */
export function elevationOf(up, { half, across }, scene) {
  const cell = (2 * half) / (across - 1), wet = within(scene.water), dry = within(scene.land), anyLand = scene.land?.length > 0;
  let own = () => 0;
  if (scene.hills) {
    const h = scene.hills, heights = new Float64Array(h.steps.length), step = (2 * h.half) / (h.across - 1);
    let sum = 0;
    h.steps.forEach((s, i) => { heights[i] = (sum += s) / 10; });
    own = (x, y) => { const c = Math.round((x + h.half) / step), r = Math.round((h.half - y) / step); return c < 0 || r < 0 || c >= h.across || r >= h.across ? null : heights[r * h.across + c]; };
  }
  const land = [], all = [];
  for (let k = 0; k < up.length; k++) {
    const x = (k % across) * cell - half, y = half - Math.floor(k / across) * cell, here = own(x, y);
    if (here === null) continue;
    all.push(up[k] - here);
    if ((!anyLand || dry([x * 2, y * 2])) && !wet([x * 2, y * 2])) land.push(up[k] - here);
  }
  const zero = middle(land.length > all.length / 50 ? land : all);
  return Math.abs(zero) < SEA ? 0 : Math.round(zero * 10) / 10;
}

/** Writes `elevation` in a place's place.json, and changes nothing else. */
export async function addElevation(folder, say = () => {}, read = worldHeights) {
  const file = join(folder, "place.json"), place = JSON.parse(readFileSync(file, "utf8")), scene = JSON.parse(readFileSync(join(folder, "scene.json"), "utf8"));
  if (Number.isFinite(scene.hills?.low)) return say(`${place.name} already says how high it is: its heights count from ${scene.hills.low} m above the sea.`);
  const half = scene.hills?.half ?? place.reach, across = 121, elevation = elevationOf(await read(place.center, half, across, { us: place.id.startsWith("us/") }), { half, across }, scene);
  // Only its own line changes, so the rest of the file keeps the layout someone gave it.
  const text = readFileSync(file, "utf8").replace(/^ {2}"elevation": .*\n/m, ""), out = text.replace(/^( {2}"reach": [\d.]+),?$/m, `$1,\n  "elevation": ${elevation},`);
  if (JSON.parse(out).elevation !== elevation) throw new Error(`${file} needs a "reach" on a line of its own.`);
  writeFileSync(file, out);
  say(`${place.name}: its zero is ${elevation} m above the sea.`);
}
