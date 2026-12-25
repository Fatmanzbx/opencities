// Pittsburgh's Duquesne Incline, the fountain at the Point, and what holds up its yellow bridges: stone piers, girders and sidewalks. All drawn in code.
// Lines and heights are measured from the 2019 USGS laser scan (3D Elevation Program). Colors and small parts are estimated from openly licensed photos on Wikimedia Commons.
// The bridges' towers, chains and arches are in places/us/pittsburgh/bridges, because people bump into any part of a model that hangs over a road.
// Run with: node site/scripts/art/pittsburgh.mjs places/us/pittsburgh [name ...]
// Or save one as a file: node site/scripts/art/pittsburgh.mjs --save duquesne-incline out.glb
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { groundFrom } from "../../../packages/opencities/src/builder/bridges.mjs";
import { project } from "../../../packages/opencities/src/builder/geo.mjs";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { along, glb, round, shape } from "./tools.mjs";

const { PI, cos, sin, hypot, max, min, abs, ceil } = Math, KY = 111320, RIVER = 216.4;

/** Draws along a line on the map. `s` is meters from its start, `m` meters to its left, and heights are meters above the sea. `zero` is the height of the model's own spot. */
function onLine([a, c], home, zero) {
  const KX = KY * cos((a[0] * PI) / 180), far = [(c[1] - a[1]) * KX, (c[0] - a[0]) * KY], long = hypot(...far), [e, n] = far.map((v) => v / long), g = shape();
  const flat = (s, m) => [e * s - n * m, n * s + e * m], [hx, hy] = flat(...home), p = (s, m, h) => { const [x, y] = flat(s, m); return [x - hx, h - zero, hy - y]; };
  const stops = (from, to, step) => { const k = max(1, ceil((to - from) / step - 1e-6)); return Array.from({ length: k + 1 }, (_, i) => from + ((to - from) * i) / k); };
  const b = {
    g, p, long, stops, at: [a[0] + hy / KY, a[1] + hx / KX],
    bar(mat, q, r, w, h = w) { g.bar(mat, p(...q), p(...r), w, h); },
    /** A long solid between two distances from the middle. Its top and bottom follow the way. */
    run(mat, from, to, m0, m1, top, bottom, step = 12) {
      const [l, r] = [max(m0, m1), min(m0, m1)], rows = stops(from, to, step).map((s) => [p(s, l, bottom(s)), p(s, r, bottom(s)), p(s, r, top(s)), p(s, l, top(s))]);
      for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < 4; k++) g.quad(mat, rows[i][k], rows[i][(k + 1) % 4], rows[i + 1][(k + 1) % 4], rows[i + 1][k]);
      g.quad(mat, ...rows[0]); g.quad(mat, ...rows.at(-1).toReversed());
    },
    /** A block from `low` to `high` across the line and `thick` along it. `nose` rounds its two ends, and `lean` makes the foot wider. */
    pier(mat, s, thick, low, high, h0, h1, nose = 0, lean = 0) {
      const ring = (h, k) => [1, -1].flatMap((way) => { const m = way > 0 ? high + k : low - k, t = thick / 2 + k; return nose ? Array.from({ length: 7 }, (_, i) => { const q = (i / 6) * PI - PI / 2; return p(s - t * sin(q) * way, m + way * (cos(q) - 1) * nose, h); }) : [p(s + t * way, m, h), p(s - t * way, m, h)]; });
      g.skin(mat, [ring(h0, lean), ring(h1, 0)]);
    },
  };
  return b;
}

const GOLD = "metal #d9a92f", PALE = "metal #d3b24a", STONE = "ashlar #a89a84", DARK = "metal #3a3d3f";

/** One of the Three Sisters under its road: two piers in the river, girders under the chains, sidewalks on brackets, and stone posts on the banks. */
const sister = (id, name, building, line, towers, posts, mid = 0) => ({
  id, name, building, home: (long) => [long / 2, mid], line,
  draw(b, zero, roads) {
    const road = roads(line), up = (d) => (s) => along(road, s) + d;
    for (const k of [-1, 1]) {
      b.run(GOLD, 8, b.long - 8, mid + k * 6.1, mid + k * 6.8, up(-0.5), up(-2.9), 10);
      b.run("concrete #b9b3a6", 0, b.long, mid + k * 7.3, mid + k * 9.45, up(0.12), up(-0.2), 10);
      b.run(GOLD, 0, b.long, mid + k * 9.3, mid + k * 9.55, up(0.1), up(-0.75), 10);
      // The railing has solid panels between its posts.
      b.run(GOLD, 0, b.long, mid + k * 9.38, mid + k * 9.46, up(0.95), up(0.3), 10);
      b.run(GOLD, 0, b.long, mid + k * 9.34, mid + k * 9.5, up(1.2), up(1.08), 10);
      for (const s of b.stops(4, b.long - 4, 5)) { const h = along(road, s); b.bar(GOLD, [s, mid + k * 9.42, h], [s, mid + k * 9.42, h + 1.2], 0.14); b.bar(GOLD, [s, mid + k * 6.8, h - 2.3], [s, mid + k * 9.4, h - 0.6], 0.22, 0.35); }
      for (const s of posts) b.pier(STONE, s, 5, mid + k * 11.5 - 2, mid + k * 11.5 + 2, RIVER - 0.4, 230.2, 0.8, 0.2);
    }
    for (const s of b.stops(10, b.long - 10, 7)) { const h = along(road, s) - 1.3; b.bar(GOLD, [s, mid - 6.4, h], [s, mid + 6.4, h], 0.35, 1); }
    for (const s of towers) {
      const h = along(road, s);
      b.pier(STONE, s, 6.4, mid - 10.4, mid + 10.4, RIVER - 1.4, h - 5, 3.2, 0.5);
      for (const k of [-1, 1]) b.pier(GOLD, s, 2.6, mid + k * 6.45 - 1.5, mid + k * 6.45 + 1.5, h - 5, h - 2.8);
    }
  },
  notes: "The towers' spots, the sidewalks' width and the stone posts are measured from the 2019 USGS laser scan. The girders follow the road as the map draws it. The size and height of the river piers, the depth of the girders, the railing and all colors are estimated from openly licensed photos.",
});

/** The yellow trusses that stiffen a double bridge between its two roads. */
const double = (id, name, building, line, road, gap, half, [from, to], panels) => ({
  id, name, building, home: (long) => [long / 2, 0], line,
  draw(b) {
    const top = (s) => along(road, s) - 0.55, low = (s) => along(road, s) - gap - 0.35, spots = b.stops(from, to, (to - from) / panels);
    for (const m of [-half, half]) {
      b.run(PALE, from, to, m - 0.35, m + 0.35, (s) => top(s) + 0.5, (s) => top(s) - 0.4, 14);
      b.run(PALE, from, to, m - 0.35, m + 0.35, (s) => low(s) + 0.4, (s) => low(s) - 0.5, 14);
      spots.slice(1).forEach((s, i) => { const a = spots[i]; if (i % 2) b.bar(PALE, [a, m, top(a)], [s, m, low(s)], 0.4, 0.5); else b.bar(PALE, [a, m, low(a)], [s, m, top(s)], 0.4, 0.5); });
      for (const s of spots) b.bar(PALE, [s, m, low(s)], [s, m, top(s)], 0.35, 0.4);
    }
  },
  notes: "The roads' line and heights are measured from the 2019 USGS laser scan. The number of panels, the thickness of the steel and the color are estimated from openly licensed photos.",
});

/** The incline's track, from the lower station up the hill: distance and height above the sea. */
const TRACK = [[6, 239.5], [12, 243], [24, 250], [36, 257.6], [48, 264.6], [60, 271.6], [72, 279], [84, 286], [96, 292.2], [108, 299.4], [120, 306.5], [132, 314], [144, 320.6], [156, 327.6], [168, 334.6], [180, 342], [192, 348.6]];
const HILL = [[0, 230], [12, 235], [48, 244], [60, 252], [72, 266], [84, 281], [96, 291], [120, 302], [144, 315], [168, 330], [192, 344]];

const MODELS = {
  "duquesne-incline": {
    name: "Duquesne Incline", building: "w54834750", line: [[40.4398317, -80.0176226], [40.4383395, -80.0187226]], home: () => [0, 0],
    draw(b) {
      const up = (d) => (s) => along(TRACK, s) + d, mid = -0.2, end = 191, WOOD = "wood #5b5046";
      for (const m of [-3.7, -2.7, -0.9, 0.9, 2.7, 3.7]) b.run(DARK, 6, end, mid + m - 0.17, mid + m + 0.17, up(-0.3), up(-1.1), 12);
      for (const track of [-1.8, 1.8]) for (const r of [-0.76, 0.76]) b.run("metal #8b8884", 6, end, mid + track + r - 0.06, mid + track + r + 0.06, up(0.16), up(0), 12);
      for (let s = 7; s < end; s += 1.6) b.bar(WOOD, [s, mid - 3.9, along(TRACK, s) - 0.15], [s, mid + 3.9, along(TRACK, s) - 0.15], 0.5, 0.24);
      // Steel legs where the track runs high above the slope.
      for (let s = 14; s < end; s += 9) {
        const top = along(TRACK, s) - 1, foot = along(HILL, s) - 1;
        if (top - foot < 2.5) continue;
        for (const k of [-1, 1]) b.bar(DARK, [s, mid + k * 4.4, foot], [s, mid + k * 3.2, top], 0.4);
        b.bar(DARK, [s, mid - 3.3, top], [s, mid + 3.3, top], 0.4);
        for (let h = foot + 1.5; h + 5 < top; h += 6) { b.bar(DARK, [s, mid - 3.9, h], [s, mid + 3.7, h + 5], 0.2); b.bar(DARK, [s, mid + 3.9, h], [s, mid - 3.7, h + 5], 0.2); }
        if (s + 9 < end) for (const k of [-1, 1]) b.bar(DARK, [s, mid + k * 4.2, foot + 1.5], [s + 9, mid + k * 3.2, along(TRACK, s + 9) - 1], 0.2);
      }
      // One car goes up while the other comes down. Each stands level on a sloping frame.
      for (const [s, track] of [[62, -1.8], [136, 1.8]]) {
        const RED = "paint #a5262b", TRIM = "paint #d8b455", m = mid + track, floor = along(TRACK, s + 4) + 0.9, w = 1.45;
        const block = (mat, a, c, half, h0, h1) => b.pier(mat, s + (a + c) / 2, c - a, m - half, m + half, h0, h1);
        for (const k of [-1, 1]) { b.bar(DARK, [s - 4, m + k * 0.9, along(TRACK, s - 4) + 0.5], [s + 4, m + k * 0.9, along(TRACK, s + 4) + 0.5], 0.3, 0.5); for (const a of [-3.6, 0]) b.bar(DARK, [s + a, m + k * 1.1, along(TRACK, s + a) + 0.4], [s + a, m + k * 1.1, floor], 0.3); }
        block(DARK, -4.1, 4.1, w, floor - 0.35, floor);
        block(RED, -4, 4, w, floor, floor + 1);
        block("glass #2b3338", -3.9, 3.9, w - 0.08, floor + 1, floor + 2.1);
        for (let a = -4; a <= 4.01; a += 1) for (const k of [-1, 1]) b.bar(abs(a) > 3.9 || abs(a) < 0.1 ? RED : TRIM, [s + a * 0.985, m + k * (w - 0.06), floor + 1], [s + a * 0.985, m + k * (w - 0.06), floor + 2.1], 0.16);
        block(RED, -4, 4, w, floor + 2.1, floor + 2.5);
        block("slate #26282a", -4.4, 4.4, w + 0.2, floor + 2.5, floor + 2.75);
        block(RED, -3.4, 3.4, 0.75, floor + 2.75, floor + 3.1);
        block("slate #26282a", -3.7, 3.7, 0.95, floor + 3.1, floor + 3.3);
      }
    },
    notes: "The track's line, slope and width, and how high it stands over the hill, are measured from the 2019 USGS laser scan. The legs, the ties, the two cars and where they stand on the track, and all colors are estimated from openly licensed photos.",
  },
  "point-state-park-fountain": {
    name: "Point State Park Fountain", building: "w1037461399", at: [40.441823, -80.01278], line: [[40.441823, -80.01278], [40.4428, -80.01278]], home: () => [0, 0],
    draw(b, zero) {
      const { g } = b, ring = (r0, r1, h0, h1, mat) => { const n = 48, a = round(r1, h0 - zero, n), c = round(r1, h1 - zero, n), d = round(r0, h1 - zero, n), e = round(r0, h0 - zero, n); for (let i = 0; i < n; i++) { const k = (i + 1) % n; g.quad(mat, a[i], a[k], c[k], c[i]); g.quad(mat, c[i], c[k], d[k], d[i]); g.quad(mat, d[i], d[k], e[k], e[i]); } };
      const WATER = "glass #7fa3b0", SPRAY = "paint #f1f6f8", GRANITE = "stone #b9b2a6";
      ring(27, 28.6, 217.6, 219, GRANITE);
      g.skin(WATER, [round(27.1, 218.2 - zero, 48), round(27.1, 218.45 - zero, 48)]);
      ring(5, 6, 217.8, 219.1, GRANITE);
      g.skin(WATER, [round(5.1, 218.3 - zero, 32), round(5.1, 218.9 - zero, 32)]);
      // The jet reaches 46 m. It is a bundle of thin streams that part and end at different heights.
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4, out = i ? 0.55 : 0, high = i ? 46 * (0.97 - 0.045 * i) : 46, at = (t) => [cos(a) * out * (0.5 + 1.1 * t), sin(a) * out * (0.5 + 1.1 * t)];
        g.skin(SPRAY, [[0, 0.3], [0.3, 0.36], [0.7, 0.5], [0.9, 0.42], [1, 0.06]].map(([t, r]) => round(r, 218.5 + high * t - zero, 7, ...at(t))));
      }
    },
    notes: "The round basin's place, width and rim are measured from OpenStreetMap and the 2019 USGS laser scan. The jet is drawn at its published height of 46 m, as when it runs in the warm months. The width of the jet and all colors are estimated from openly licensed photos.",
  },
};
for (const m of [
  sister("roberto-clemente-bridge", "Roberto Clemente Bridge", "w11713124", [[40.4442438, -80.0028209], [40.4468838, -80.0038118]], [88, 220], [22.5, 286]),
  sister("andy-warhol-bridge", "Andy Warhol Bridge", "w28388921", [[40.4448269, -80.0009475], [40.4476388, -80.001956]], [88, 223], [21, 291]),
  sister("rachel-carson-bridge", "Rachel Carson Bridge", "w55178637", [[40.4453897, -79.9991157], [40.447944, -80.0003869]], [88, 220], [23, 285], 0.55),
  double("fort-pitt-bridge", "Fort Pitt Bridge", "w1244965378", [[40.4382957, -80.0124003], [40.4394042, -80.0103226]], [[-20, 246.7], [-5, 246.5], [40, 245.5], [100, 243.9], [160, 242], [205, 240.3], [225, 239.5]], 7.4, 9.6, [-9.3, 219.3], 30),
  double("fort-duquesne-bridge", "Fort Duquesne Bridge", "w642309564", [[40.4437309, -80.0090115], [40.4455537, -80.0095989]], [[-20, 238.2], [-5, 238.8], [25, 239.8], [55, 240.6], [100, 241.2], [130, 241.3]], 6.8, 9.5, [-6.5, 122.5], 18),
]) MODELS[m.id] = m;

/** A model and its spot. Heights are above the sea, so its own zero is the ground of the finished map. */
export function drawn(id, { groundAt, roads }) {
  const o = MODELS[id]; if (!o) throw new Error(`${id} isn't one of ${Object.keys(MODELS).join(", ")}.`);
  const KX = KY * cos((o.line[0][0] * PI) / 180), long = hypot((o.line[1][1] - o.line[0][1]) * KX, (o.line[1][0] - o.line[0][0]) * KY), first = onLine(o.line, o.home(long), 0), at = first.at.map((v) => Math.round(v * 1e6) / 1e6), zero = groundAt(at), b = onLine(o.line, o.home(long), zero);
  o.draw(b, zero, roads);
  return { ...o, id, at, shape: b.g };
}

const [folder, ...names] = process.argv.slice(2);
/** The finished map's ground at a spot, and the height of its raised road along a line, as [meters from the start, height]. */
function mapOf(f) {
  const { center } = JSON.parse(readFileSync(join(f, "place.json"), "utf8")), scene = JSON.parse(readFileSync(join(f, "scene.json"), "utf8")), ground = groundFrom(scene.hills), { to } = project(center), flat = ([lat, lon]) => to({ lat, lon });
  return {
    groundAt: (q) => ground(flat(q)),
    roads: (line) => {
      const [a, c] = line.map(flat), long = hypot(c[0] - a[0], c[1] - a[1]), e = [(c[0] - a[0]) / long, (c[1] - a[1]) / long], spots = new Map();
      for (const [w, ...q] of scene.decks) if (w >= 8) for (let i = 0; i < q.length; i += 3) { const x = q[i] - a[0], y = q[i + 1] - a[1], s = (x * e[0] + y * e[1]) / 2; if (abs(y * e[0] - x * e[1]) < 8 && s > -0.5 && s < long / 2 + 2) spots.set(s, q[i + 2] / 2); }
      return [...spots].sort((p, q) => p[0] - q[0]);
    },
  };
}
if (folder === "--save") writeFileSync(names[1], glb(drawn(names[0], mapOf("places/us/pittsburgh")).shape));
else if (folder) {
  const out = mkdtempSync(join(tmpdir(), "pittsburgh-")), map = mapOf(folder);
  try {
    for (const id of names.length ? names : Object.keys(MODELS)) {
      const { name, building, at, shape: g, notes } = drawn(id, map), file = join(out, `${id}.glb`);
      writeFileSync(file, glb(g));
      await addLandmark(folder, file, { id, name, building, at, by: "trxphxle", source: "https://www.usgs.gov/3d-elevation-program", license: "ODbL-1.0", credit: "US Geological Survey 3D Elevation Program", notes: `Drawn in code by site/scripts/art/pittsburgh.mjs. ${notes}` }, console.log);
    }
  } finally { rmSync(out, { recursive: true }); }
}
