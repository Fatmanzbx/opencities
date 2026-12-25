// The ten bridges over the Vistula in Warsaw, drawn in code and put on the map with their measured road heights.
// The middle lines, widths and heights are measured from GUGiK's open surface model (NMPT, 0.5 m). The piers' spots come from OpenStreetMap, or from published spans. Colors, girders and small parts are estimated from openly licensed photos on Wikimedia Commons.
// Run with: node site/scripts/art/vistula-bridges.mjs places/pl/warsaw [name ...], then: npm run roads -- places/pl/warsaw
// Or save one as a file: node site/scripts/art/vistula-bridges.mjs --save poniatowski-bridge out.glb
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { glb, mix, shape } from "./tools.mjs";

const { PI, cos, sin, hypot, max, min, abs, round, ceil } = Math;
// Height above the map's zero, which is 73 m above the sea. The river is at 0 on the map, and every foot stands a little under it.
const FOOT = -1.5, KY = 111320;
/** The middle of each bridge from west to east: latitude, longitude and height of the road or rails. */
const LINES = {
  gdanski: [[52.259954,21.006839,23.34],[52.262038,21.013814,23.33]],
  citadel: [[52.260205,21.00662,23.38],[52.260364,21.007152,23.46],[52.262193,21.013263,23.42]],
  slasko: [[52.247955,21.018895,19.88],[52.248732,21.020708,19.99],[52.250597,21.025061,19.86]],
  swieto: [[52.240616,21.031366,16.0],[52.240669,21.031487,16.12],[52.241041,21.032335,17.77],[52.241359,21.033061,18.77],[52.241572,21.033545,19.12],[52.241943,21.034392,19.17],[52.241996,21.034513,19.15],[52.242474,21.035603,17.76],[52.243005,21.036813,15.8],[52.243111,21.037055,15.6]],
  srednicowy: [[52.237543,21.034929,22.27],[52.239565,21.038948,22.37],[52.240662,21.04113,22.25]],
  poniat: [[52.235226,21.037573,22.86],[52.235284,21.037854,22.91],[52.235544,21.039121,24.07],[52.23589,21.04081,24.03],[52.236034,21.041514,24.11],[52.236236,21.042499,23.84],[52.23638,21.043203,23.33],[52.23664,21.044469,21.99],[52.236698,21.044751,21.8]],
  viaduct: [[52.233017,21.026807,30.22],[52.233075,21.027088,30.16],[52.233132,21.02737,29.93],[52.233765,21.030463,26.62],[52.233822,21.030744,26.41],[52.234024,21.031728,26.02],[52.23437,21.033415,24.29],[52.234631,21.034679,23.88],[52.235064,21.036787,22.36],[52.235151,21.037209,22.39],[52.235209,21.03749,22.56]],
  lazien: [[52.224143,21.043164,19.03],[52.224937,21.047062,21.13],[52.225561,21.050125,21.85],[52.226185,21.053187,22.32],[52.226582,21.055136,21.56]],
  grota: [[52.284908,20.99002,19.26],[52.286048,20.99251,19.94],[52.286482,20.993458,20.07],[52.287024,20.994644,19.99],[52.287512,20.995711,19.65],[52.288109,20.997015,19.02],[52.288435,20.997727,18.56],[52.288543,20.997964,18.51]],
  siekier: [[52.211576,21.088124,19.03],[52.211975,21.088721,19.3],[52.214194,21.092184,21.35],[52.214456,21.09259,21.55],[52.214848,21.093201,21.63],[52.215305,21.093913,21.54],[52.21583,21.094724,21.09],[52.21635,21.095541,20.19],[52.216806,21.096256,19.11],[52.216871,21.096359,19.03]],
  kladka: [[52.245657,21.024333,17.27],[52.245706,21.02446,17.96],[52.245758,21.024584,18.26],[52.245812,21.024705,18.75],[52.24587,21.024822,19.08],[52.246111,21.025278,20.16],[52.246376,21.025675,20.56],[52.246583,21.025972,20.94],[52.246723,21.026169,20.92],[52.24707,21.026662,20.53],[52.247209,21.026858,20.63],[52.24728,21.026954,20.12],[52.247351,21.02705,19.96],[52.247416,21.027166,19.59],[52.247642,21.027641,17.41],[52.247938,21.028216,14.68],[52.247998,21.028329,14.27],[52.248058,21.028443,14.19]]
};

/** A bridge drawn along its own line: `s` meters from its west end, `m` meters to the left of its middle (downstream), and `h` meters above the map's zero. */
function bridge(line) {
  const g = shape(), KX = KY * cos((line[0][0] * PI) / 180), flat = line.map(([lat, lon, h]) => [(lon - line[0][1]) * KX, (lat - line[0][0]) * KY, h]);
  const ends = [0]; for (let i = 1; i < flat.length; i++) ends.push(ends[i - 1] + hypot(flat[i][0] - flat[i - 1][0], flat[i][1] - flat[i - 1][1]));
  const long = ends.at(-1);
  const spot = (s) => { let i = 1; while (i < ends.length - 1 && s > ends[i]) i++; const t = (s - ends[i - 1]) / (ends[i] - ends[i - 1]); return flat[i].map((v, j) => mix(flat[i - 1][j], v, j === 2 ? min(1, max(0, t)) : t)); };
  const home = spot(long / 2), base = round(home[2] * 10) / 10, at = [line[0][0] + home[1] / KY, line[0][1] + home[0] / KX];
  const way = (s) => { const a = spot(s - 5), b = spot(s + 5), l = hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const p = (s, m, h) => { const [x, y] = spot(s), [e, n] = way(s); return [x - n * m - home[0], h - base + 0.2, -(y + e * m - home[1])]; };
  const road = (s) => spot(s)[2], val = (f, s) => (typeof f === "function" ? f(s) : f);
  const stops = (a, b, step) => { const n = max(1, ceil((b - a) / step - 1e-6)); return Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n)); };
  const b = {
    g, p, place: (s) => { const [x, y] = spot(s); return [line[0][0] + y / KY, line[0][1] + x / KX].map((v) => round(v * 1e6) / 1e6); }, road, long, at, base, stops,
    /** A straight bar between two points given as [s, m, h]. */
    bar(mat, a, c, w, h = w) { g.bar(mat, p(...a), p(...c), w, h); },
    /** A long solid from `a` to `b`. Its sides, top and bottom may change along the way. */
    run(mat, a, c, left, right, top, bottom, step = 12, under = mat) {
      const ring = (s) => { const [l, r, t, u] = [left, right, top, bottom].map((f) => val(f, s)); return [p(s, l, u), p(s, r, u), p(s, r, t), p(s, l, t)]; }, rows = stops(a, c, step).map(ring);
      for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < 4; k++) g.quad(k === 0 ? under : mat, rows[i][k], rows[i][(k + 1) % 4], rows[i + 1][(k + 1) % 4], rows[i + 1][k]);
      g.quad(mat, ...rows[0]); g.quad(mat, ...rows.at(-1).toReversed());
    },
    /** A block standing at `s`, `thick` along the bridge and from `low` to `high` across it. `lean` makes the foot wider: [along, low side, high side]. `nose` gives it pointed or round ends. */
    pier(mat, s, thick, low, high, h0, h1, { lean = [0, 0, 0], nose = 0, points = 3 } = {}) {
      const ring = (h, k) => {
        const t = thick / 2 + lean[0] * k, a = low - lean[1] * k, c = high + lean[2] * k, end = (m, way) => (nose ? Array.from({ length: points + 2 }, (_, i) => { const q = (i / (points + 1)) * PI - PI / 2; return [t * sin(q) * -way, m + way * (cos(q) * nose - nose)]; }) : [[t * way, m], [-t * way, m]]);
        return [...end(c, 1), ...end(a, -1)].map(([ds, m]) => p(s + ds, m, h));
      };
      g.skin(mat, [ring(h0, 1), ring(h1, 0)], { cap: true });
    },
    rail(mat, a, c, m, height = 1.1, gap = 3, foot = 0.05, low = true) {
      const spots = stops(a, c, gap), up = (s) => road(s) + foot;
      for (const s of spots) b.bar(mat, [s, val(m, s), up(s)], [s, val(m, s), up(s) + height], 0.09);
      const rows = stops(a, c, 12);
      for (let i = 0; i + 1 < rows.length; i++) for (const k of low ? [1, 0.66, 0.33] : [1]) b.bar(mat, [rows[i], val(m, rows[i]), up(rows[i]) + height * k], [rows[i + 1], val(m, rows[i + 1]), up(rows[i + 1]) + height * k], k === 1 ? 0.13 : 0.06);
    },
    /** A flat steel lattice: two chords, with uprights and slanting bars between them. */
    truss(mat, a, c, m, top, bottom, panels, { chord = 0.6, web = 0.4, posts = true } = {}) {
      const s = stops(a, c, (c - a) / panels), T = (i) => [s[i], m, val(top, s[i])], B = (i) => [s[i], m, val(bottom, s[i])];
      for (let i = 0; i < panels; i++) {
        b.bar(mat, T(i), T(i + 1), web, chord); b.bar(mat, B(i), B(i + 1), web, chord);
        if (i % 2) b.bar(mat, T(i), B(i + 1), web * 0.8); else b.bar(mat, B(i), T(i + 1), web * 0.8);
        if (posts && i) b.bar(mat, T(i), B(i), web * 0.6);
      }
      for (const i of [0, panels]) b.bar(mat, T(i), B(i), web);
    },
    cross(mat, spots, low, high, h, w = 0.35, d = 0.7) { for (const s of spots) b.bar(mat, [s, low, val(h, s)], [s, high, val(h, s)], w, d); },
    lamp(mat, s, m, height, reach) { const h = road(s); b.bar(mat, [s, m, h], [s, m, h + height], 0.2); b.bar(mat, [s, m, h + height], [s, m + reach, h + height + 0.3], 0.12); b.bar("lamp #ffe2ad", [s, m + reach, h + height + 0.2], [s, m + reach * 1.35, h + height + 0.3], 0.35, 0.16); },
    /** A steel gantry that carries the wires over railway tracks. */
    mast(mat, s, low, high, height = 7.2) { const h = road(s); for (const m of [low, high]) b.bar(mat, [s, m, h - 0.5], [s, m, h + height], 0.26); b.bar(mat, [s, low, h + height - 0.4], [s, high, h + height - 0.4], 0.22, 0.4); },
    tracks(middles) { for (const m of middles) { b.run("stone #6f655b", 0, long, m + 1.35, m - 1.35, (s) => road(s) + 0.06, (s) => road(s) - 0.1, 40); for (const r of [-0.72, 0.72]) b.run("metal #7d7067", 0, long, m + r + 0.06, m + r - 0.06, (s) => road(s) + 0.22, (s) => road(s), 40); } },
  };
  return b;
}
const up = (b, d) => (s) => b.road(s) + d;
/** The road's own slab. The map draws the asphalt, so the slab lies just under it, and only the sidewalks at its edges rise to the road's height. */
function slab(b, a, c, half, edge, thick, mat, walk = 1.6) {
  b.run(mat, a, c, half - 0.3, 0.3 - half, up(b, -0.3), up(b, -thick), 10);
  for (const k of [-1, 1]) b.run(edge, a, c, k * half, k * (half - walk), up(b, 0.08), up(b, -thick - 0.15), 10);
}

const BRIDGES = {
  "gdanski-bridge": { name: "Most Gdański", building: "w175348773", line: "gdanski", width: 17, draw(b) {
    const G = "metal #5f9a8e", LIGHT = "metal #d5d8d2", STONE = "ashlar #b3a084", DECK = "concrete #a7a69f", H = 8.5, spans = [82.8, 150.4, 217.8, 285.3, 353.1, 420.6, 487.7];
    slab(b, 0, b.long, H, "metal #c9ccc6", 0.8, DECK, 1.8);
    for (const k of [-1, 1]) { b.rail(LIGHT, 0, b.long, k * (H - 0.15), 1.15, 3); b.run(G, 0, b.long, k * 5.9, k * 5.1, up(b, -0.8), up(b, -1.7), 12); }
    // Trams run on the lower deck, between the trusses, and people walk outside them.
    b.run("concrete #8c8a83", 0, b.long, 8.9, -8.9, up(b, -6.9), up(b, -7.3), 14);
    for (const k of [-1, 1]) { b.run(LIGHT, 0, b.long, k * 9, k * 8.88, up(b, -5.75), up(b, -7.5), 14); for (let s = 0; s < b.long; s += 13.5) b.bar(G, [s, k * 8.6, b.road(s) - 7.4], [s, k * 5.5, b.road(s) - 8.4], 0.25); }
    const all = [15.3, ...spans, b.long];
    for (let i = 0; i + 1 < all.length; i++) for (const m of [-5.5, 5.5]) b.truss(G, all[i], all[i + 1], m, up(b, -1.5), up(b, -7.7), max(4, 2 * round((all[i + 1] - all[i]) / 13.5)), { chord: 0.75, web: 0.55 });
    b.cross(G, b.stops(0, b.long, 6.75), -8.2, 8.2, up(b, -1.1)); b.cross(G, b.stops(0, b.long, 6.75), -5.5, 5.5, up(b, -7.7));
    for (const s of spans) { b.pier(STONE, s, 4, -5.6, 5.9, FOOT, 14.3, { lean: [0.5, 3.2, 0.5], nose: 0.6 }); b.pier("concrete #b9b0a0", s, 4.4, -6, 6.2, 14.3, 15, {}); }
    for (const s of [15.9, 36.1, 61.6]) for (const m of [-5.5, 5.5]) b.pier("concrete #a9a59b", s, 1.7, m - 1, m + 1, FOOT, 15.2);
    b.pier("ashlar #a39781", 1.5, 5, -9, 9, FOOT, 15.6); b.pier("ashlar #a39781", b.long - 1.5, 5, -9, 9, FOOT, 15.6);
    for (let s = 20; s < b.long; s += 36) for (const k of [-1, 1]) b.lamp(LIGHT, s, k * 7.2, 9, -k * 1.8);
  }, notes: "The road deck's line, height and width are measured from GUGiK's surface model, and the piers' spots and sizes from OpenStreetMap. The trusses, the lower tram deck and all colors are estimated from openly licensed photos." },

  "citadel-rail-bridge": { name: "Most kolejowy przy Cytadeli", building: "w332078023", line: "citadel", width: 11, draw(b) {
    const G = "metal #4f7f76", RUST = "metal #6d5146", STONE = "ashlar #8d7660", spans = [84, 151.5, 218.9, 286.2, 355, 420.9, 487];
    b.run(RUST, 0, b.long, 5.25, -5.25, up(b, -0.1), up(b, -0.5), 20);
    b.tracks([-2.1, 2.1]);
    const all = [16, ...spans];
    for (let i = 0; i + 1 < all.length; i++) for (const m of [-3.6, 3.6]) b.truss(G, all[i], all[i + 1], m, up(b, -1.2), up(b, -7.2), 12, { chord: 0.7, web: 0.5 });
    for (const k of [-1, 1]) { b.rail(RUST, 0, b.long, k * 5.4, 1.1, 3, 0, false); b.run(G, 0, b.long, k * 5.5, k * 5.3, up(b, -0.05), up(b, -0.8), 20); }
    b.cross(G, b.stops(0, b.long, 5.6), -5.2, 5.2, up(b, -0.85), 0.35, 0.7); b.cross(G, b.stops(16, 487, 11.2), -3.6, 3.6, up(b, -7.2), 0.35, 0.4);
    // A wide pipe runs along the side that faces the road bridge.
    const pipe = b.stops(4, b.long - 4, 32), ring = (s) => Array.from({ length: 10 }, (_, i) => b.p(s, -6.4 + 0.75 * cos((i / 10) * 2 * PI), 18.4 + 0.75 * sin((i / 10) * 2 * PI)));
    for (let i = 0; i + 1 < pipe.length; i++) { const a = ring(pipe[i]), c = ring(pipe[i + 1]); a.forEach((q, k) => b.g.quad("metal #7ba39b", q, a[(k + 1) % 10], c[(k + 1) % 10], c[k])); }
    for (const s of b.stops(18, 486, 11.2)) b.bar(G, [s, -6.4, 17.6], [s, -3.6, 17], 0.25);
    for (const s of spans.slice(0, 6)) { b.pier(STONE, s, 4.6, -7, 7.6, FOOT, 14.9, { lean: [0.45, 0.8, 0.8], nose: 2 }); b.pier("ashlar #9c8871", s, 5, -7.2, 7.8, 14.9, 15.7, { nose: 2 }); }
    b.pier(STONE, 8, 16, -6.5, 6.5, FOOT, 22.7); b.pier(STONE, 487 + (b.long - 487) / 2, b.long - 484, -6.5, 6.5, FOOT, 22.7);
    for (let s = 22; s < b.long; s += 48) b.mast("metal #59605e", s, -4.9, 4.9);
  }, notes: "The line, height and width of the rails' deck are measured from GUGiK's surface model, and the piers' spots and sizes from OpenStreetMap. The trusses, the wide pipe, the masts and all colors are estimated from openly licensed photos." },

  "srednicowy-rail-bridge": { name: "Most Średnicowy", building: "w329005596", line: "srednicowy", width: 17.5, draw(b) {
    const G = "metal #b8ab9c", RUST = "metal #7a5a4a", STONE = "ashlar #8b7866", piers = [31.6, 123.9, 217.9, 311.7, 405.9, 498.2];
    b.run(RUST, 0, b.long, 8.5, -8.5, up(b, -0.1), up(b, -0.6), 20);
    b.tracks([-6.1, -2.1, 2.1, 6.1]);
    // The lower chord curves up from each pier like a flat arch.
    for (let i = 0; i + 1 < piers.length; i++) {
      const [a, c] = [piers[i], piers[i + 1]], low = (s) => { const t = (2 * (s - a)) / (c - a) - 1; return b.road(s) - 5.4 - 5.1 * t * t; };
      for (const m of [-7.6, -2.6, 2.6, 7.6]) b.truss(G, a, c, m, up(b, -1.4), low, 16, { chord: 0.75, web: abs(m) > 5 ? 0.6 : 0.45 });
      b.cross(G, b.stops(a, c, (c - a) / 16), -7.6, 7.6, (s) => low(s), 0.35, 0.4);
    }
    b.cross(RUST, b.stops(0, b.long, 5.87), -8.6, 8.6, up(b, -1), 0.35, 0.8);
    for (const k of [-1, 1]) { b.rail(RUST, 0, b.long, k * 8.65, 1.1, 3, 0, false); b.run(RUST, 0, b.long, k * 8.75, k * 8.55, up(b, 0), up(b, -0.9), 20); }
    for (const s of piers.slice(1, 5)) { b.pier(STONE, s, 5.2, -15.3, 13.4, FOOT, 9.9, { lean: [0.5, 0.7, 0.7], nose: 1 }); b.pier("ashlar #a08d79", s, 5.8, -15.6, 13.7, 9.9, 10.8, { nose: 1 }); for (const m of [-7.6, -2.6, 2.6, 7.6]) b.pier("metal #6b5f55", s, 1.4, m - 0.6, m + 0.6, 10.8, 11.8); }
    for (const s of [31.6, 498.2]) b.pier(STONE, s, 4.6, -13, 12.4, FOOT, 11.2, { lean: [0.4, 0.5, 0.5] });
    for (const [a, c] of [[0, 31.6], [498.2, b.long]]) for (const m of [-7.6, -2.6, 2.6, 7.6]) b.run(G, a, c, m + 0.25, m - 0.25, up(b, -0.6), up(b, -2.9), 12);
    b.pier(STONE, 1.5, 4, -9.5, 9.5, FOOT, 19.4); b.pier(STONE, b.long - 1.5, 4, -9.5, 9.5, FOOT, 19.4);
    for (let s = 14; s < b.long; s += 47) b.mast("metal #6d625a", s, -8.3, 8.3);
  }, notes: "The line, height and width of the rails' deck are measured from GUGiK's surface model, and the piers' spots and sizes from OpenStreetMap. The curved trusses, the masts and all colors are estimated from openly licensed photos." },

  "poniatowski-bridge": { name: "Most Poniatowskiego", building: "w368095449", line: "poniat", before: "viaduct", width: 25, draw(b) {
    const G = "metal #b3c3b7", STONE = "ashlar #a59682", DARK = "metal #2f3331", H = 12.5, piers = [47.6, 111.6, 185.6, 271.6, 345.4, 411.3, 475.7], spans = [-3, ...piers, b.long + 3];
    slab(b, 0, b.long, H, "stone #aaa294", 0.9, "concrete #8f8d85", 2.6);
    for (let i = 0; i + 1 < spans.length; i++) {
      const a = spans[i] + 2.75, c = spans[i + 1] - 2.75, foot = 9.5, top = (s) => b.road(s) - 2.1, n = max(8, 2 * round((c - a) / 9)), low = (s) => { const t = (2 * (s - a)) / (c - a) - 1; return mix(foot, top((a + c) / 2) - 0.6, 1 - t * t); };
      const s = b.stops(a, c, (c - a) / n);
      for (const m of [-11, -6.6, -2.2, 2.2, 6.6, 11]) {
        for (let j = 0; j < n; j++) {
          b.bar(G, [s[j], m, low(s[j])], [s[j + 1], m, low(s[j + 1])], 0.55, 1);
          // The arch has a second, thinner chord above the first one.
          if (abs(m) > 9) { const h = (q) => min(top(q), low(q) + 1.9); b.bar(G, [s[j], m, h(s[j])], [s[j + 1], m, h(s[j + 1])], 0.3, 0.4); const [x, y] = j % 2 ? [low, h] : [h, low]; b.bar(G, [s[j], m, x(s[j])], [s[j + 1], m, y(s[j + 1])], 0.22); }
          if (j && top(s[j]) - low(s[j]) > 1.2) b.bar(G, [s[j], m, low(s[j])], [s[j], m, top(s[j])], 0.34);
          if (abs(m) > 9 && top(s[j]) - low(s[j]) > 3.5) b.bar(G, [s[j], m, top(s[j])], [s[j + 1], m, min(top(s[j + 1]), low(s[j + 1]) + 1.9)], 0.22);
        }
        b.run(G, a, c, m + 0.3, m - 0.3, up(b, -0.9), up(b, -2.1), 14);
      }
      b.cross(G, s, -11, 11, (q) => low(q), 0.3, 0.3); b.cross(G, s, -12.2, 12.2, up(b, -1.2), 0.3, 0.6);
    }
    for (const s of piers) {
      b.pier(STONE, s, 5.5, -14.3, 14.3, FOOT, 9, { lean: [0.5, 0.6, 0.6], nose: 1.4 }); b.pier("ashlar #b3a48f", s, 6.1, -14.6, 14.6, 9, 9.7, { nose: 1.4 });
      b.pier(STONE, s, 4.2, -13.6, 13.6, 9.7, b.road(s) - 0.35);
      // Stone benches with small towers stand on both sides, over every pier.
      for (const k of [-1, 1]) {
        const h = b.road(s), side = (x, y) => [min(k * x, k * y), max(k * x, k * y)];
        b.pier(STONE, s, 6, ...side(12.3, 14.4), h - 3, h + 1.25); b.pier("ashlar #b3a48f", s, 6.3, ...side(12.2, 14.6), h + 1.25, h + 1.45);
        for (const e of [-2, 2]) { b.pier(STONE, s + e, 1.5, ...side(12.5, 14.2), h + 1.45, h + 3.3); b.pier("ashlar #8f8271", s + e, 1.9, ...side(12.3, 14.4), h + 3.3, h + 3.6); b.pier("ashlar #8f8271", s + e, 0.9, ...side(12.9, 13.8), h + 3.6, h + 4.2); }
      }
    }
    b.pier(STONE, 0.5, 4, -13.5, 13.5, FOOT, b.road(0) - 0.4); b.pier(STONE, b.long - 0.5, 4, -13.5, 13.5, FOOT, b.road(b.long) - 0.4);
    const all = [-3, ...piers, b.long + 3];
    for (const k of [-1, 1]) for (let i = 0; i + 1 < all.length; i++) b.rail(DARK, max(0, all[i] + 3), min(b.long, all[i + 1] - 3), k * 12.3, 1.2, 1.6);
    for (let s = 14; s < b.long; s += 33) for (const k of [-1, 1]) if (!piers.some((q) => abs(q - s) < 3.5)) b.lamp(DARK, s, k * 9.9, 9.5, -k * 2.4);
  }, notes: "The road's line, height and width, also on the viaduct before the bridge, are measured from GUGiK's surface model, and the seven piers' spots and sizes from OpenStreetMap. The steel arches, the stone benches, the lamps and all colors are estimated from openly licensed photos." },

  "slasko-dabrowski-bridge": { name: "Most Śląsko-Dąbrowski", building: "w334129565", line: "slasko", width: 21.5, draw(b) {
    const G = "metal #8d9896", STONE = "ashlar #9b8b78", first = 38, span = 79.25, H = 10.75, piers = [1, 2, 3, 4, 5].map((i) => first + i * span), last = min(b.long, first + 6 * span);
    slab(b, 0, b.long, H, "concrete #b7b3a8", 0.8, "concrete #9a988f", 2);
    // Plate girders, deep over the piers and shallow in the middle, so each span looks like a low arch.
    for (let i = 0; i < 6; i++) {
      const a = first + i * span, c = min(last, a + span), low = (s) => { const t = (2 * (s - a)) / span - 1; return b.road(s) - 2.4 - 4.6 * t * t; };
      for (const m of [-8.4, -2.8, 2.8, 8.4]) {
        b.run(G, a, c, m + 0.12, m - 0.12, up(b, -0.8), low, 5); b.run(G, a, c, m + 0.45, m - 0.45, (s) => low(s) + 0.08, (s) => low(s) - 0.12, 5);
        if (abs(m) > 5) for (const s of b.stops(a, c, 3.3)) b.bar(G, [s, m + Math.sign(m) * 0.2, b.road(s) - 0.9], [s, m + Math.sign(m) * 0.2, low(s)], 0.16, 0.3);
      }
      b.cross(G, b.stops(a, c, 6.6), -8.4, 8.4, (s) => mix(b.road(s) - 1, low(s), 0.35), 0.25, 1);
      for (const s of b.stops(a, c, 3.3)) for (const k of [-1, 1]) b.bar(G, [s, k * 8.5, b.road(s) - 1.9], [s, k * 10.5, b.road(s) - 0.95], 0.18, 0.35);
    }
    for (const s of piers) { b.pier(STONE, s, 4.6, -10.6, 10.6, FOOT, 11.3, { lean: [0.5, 1.2, 0.8], nose: 2 }); b.pier("ashlar #ada08b", s, 5.2, -10.9, 10.9, 11.3, 12.2, { nose: 2 }); for (const m of [-8.4, -2.8, 2.8, 8.4]) b.pier("metal #6d7473", s, 1.2, m - 0.6, m + 0.6, 12.2, 12.9); }
    for (const [a, c] of [[0, 38]]) { b.run("concrete #a29e93", a, c, 9.5, -9.5, up(b, -0.8), up(b, -2.2), 12); b.pier("ashlar #a29684", 36.5, 4, -10.7, 10.7, FOOT, b.road(36) - 0.9); b.pier("ashlar #a29684", 1.5, 3, -10.7, 10.7, FOOT, b.road(1) - 0.9); }
    b.pier("ashlar #a29684", b.long - 1.5, 4, -10.7, 10.7, FOOT, b.road(b.long) - 0.9);
    for (const k of [-1, 1]) b.rail("metal #a9b3b0", 0, b.long, k * (H - 0.12), 1.15, 2.4);
    for (let s = 16; s < b.long; s += 34) for (const k of [-1, 1]) b.lamp("metal #b9bdb8", s, k * 9.2, 9, -k * 2);
  }, notes: "The road's line, height and width are measured from GUGiK's surface model. The piers' spots are estimated from its six spans and the changes the model shows under the deck. The curved girders, the piers' shape and all colors are estimated from openly licensed photos." },

  "swietokrzyski-bridge": { name: "Most Świętokrzyski", building: "w334128128", line: "swieto", width: 31, draw(b) {
    const WHITE = "metal #d9dbd6", CONC = "concrete #b9b5a9", CABLE = "metal #eceae2", H = 15.5, tower = 305, low = up(b, -2.9);
    slab(b, 0, b.long, H, WHITE, 0.55, "metal #c4c7c2", 2.2);
    for (const k of [-1, 1]) {
      b.run(WHITE, 0, b.long, k * 9.9, k * 9.1, up(b, -0.5), low, 12); b.rail("metal #b9bfbd", 0, b.long, k * (H - 0.15), 1.15, 3);
      for (const s of b.stops(2, b.long - 2, 6)) b.bar(WHITE, [s, k * 9.9, b.road(s) - 2.2], [s, k * 14.9, b.road(s) - 0.7], 0.22, 0.45);
    }
    b.cross(WHITE, b.stops(2, b.long - 2, 6), -9.2, 9.2, up(b, -1.5), 0.3, 1.5);
    // One pylon like a letter A, with two upright posts at the top.
    const leg = (h) => (h >= 63 ? 2.05 : mix(18.2, 2.05, (h - FOOT) / (63 - FOOT))), ring = (h, k, t, w) => { const m = k * leg(h) - 0.3; return [[-t, -w], [t, -w], [t, w], [-t, w]].map(([d, e]) => b.p(tower + d, m + e, h)); };
    for (const k of [-1, 1]) { b.g.skin(CONC, [ring(FOOT, k, 2.6, 1.9), ring(20, k, 2.3, 1.6), ring(63, k, 1.8, 1.25)]); b.g.skin(CONC, [ring(63, k, 1.8, 1.25), ring(87.3, k, 1.7, 1.15)]); }
    b.run(CONC, tower - 1.5, tower + 1.5, 2.8, -3.4, 63.5, 58.5); b.run("metal #7c8184", tower - 1.2, tower + 1.2, 0.8, -1.4, 91.5, 64, 9); b.run(CONC, tower - 1.7, tower + 1.7, 2.9, -3.5, 93.3, 91, 9);
    for (const k of [-1, 1]) b.run(CONC, tower - 1.6, tower + 1.6, k * 2.9 - 0.3, k * 1.1 - 0.3, 91, 87.3, 9);
    b.run(CONC, tower - 1.6, tower + 1.6, 12.5, -12.5, b.road(tower) - 3, b.road(tower) - 5.2, 9);
    // Forty-eight cables, twelve to each side in each of the two planes.
    for (let i = 0; i < 12; i++) for (const k of [-1, 1]) for (const [side, far] of [[-1, 157], [1, 148]]) {
      const s = tower + side * mix(27, far, i / 11), h = mix(66, 87.5, i / 11);
      b.bar(CABLE, [s, k * 9.5, b.road(s) + 0.2], [tower + side * 1.2, k * 0.9 - 0.3, h], 0.26); b.bar(WHITE, [s, k * 9.5, b.road(s) - 0.3], [mix(s, tower, 0.02), k * 9.35, b.road(s) + 1.5], 0.45);
    }
    for (const s of [30, 77, 125, 445]) for (const k of [-1, 1]) b.pier(CONC, s, 3, k * 9.5 - 2, k * 9.5 + 2, FOOT, b.road(s) - 2.95, { nose: 0.7 });
    b.pier(CONC, 1, 3, -15, 15, FOOT, b.road(1) - 0.8); b.pier(CONC, b.long - 1, 3, -15, 15, FOOT, b.road(b.long) - 0.8);
    for (let s = 12; s < b.long; s += 34) if (abs(s - tower) > 6) for (const k of [-1, 1]) b.lamp("metal #c2c6c3", s, k * 12.6, 9, -k * 2.4);
  }, notes: "The road's line, height and width, the pylon's shape and the outermost cables are measured from GUGiK's surface model. The number of cables, 48, and the spans of 180 and 140 m are published. The spots of the two western piers, the space between cables and all colors are estimated from openly licensed photos." },

  "lazienkowski-bridge": { name: "Most Łazienkowski", building: "w368097098", line: "lazien", width: 28, ends: (b) => [b.place(290), b.place(713)], draw(b) {
    const G = "metal #a7aaa6", CONC = "concrete #b4aea2", H = 14, a = 290, c = 713, piers = [366.5, 456.5, 546.5, 636.5];
    slab(b, a, c, H, "concrete #bab6ab", 0.6, "metal #9b9e9a", 1.8);
    // Two steel boxes, 3.6 m deep and 2.8 m wide, carry the road.
    for (const m of [-6.8, 6.8]) { b.run(G, a, c, m + 1.4, m - 1.4, up(b, -0.6), up(b, -3.6), 14); for (const s of b.stops(a + 3, c - 3, 7.5)) for (const e of [-1.43, 1.43]) b.bar(G, [s, m + e, b.road(s) - 0.7], [s, m + e, b.road(s) - 3.5], 0.1, 0.22); }
    b.cross(G, b.stops(a + 2, c - 2, 5), -13.4, 13.4, up(b, -0.95), 0.25, 0.7);
    // Paths for walking and cycling hang under both edges.
    for (const k of [-1, 1]) {
      b.run("concrete #a9a79f", a, c, k * 14.2, k * 10.6, up(b, -4.1), up(b, -4.4), 14); b.rail("metal #b8bcb9", a, c, k * (H - 0.12), 1.15, 3); b.rail("metal #8f9694", a, c, k * 14.1, 1.2, 3, -4.1);
      for (const s of b.stops(a + 3, c - 3, 10)) { b.bar(G, [s, k * 13.9, b.road(s) - 0.7], [s, k * 13.9, b.road(s) - 4.3], 0.14); b.bar(G, [s, k * 14.1, b.road(s) - 4.45], [s, k * 8, b.road(s) - 4.45], 0.2, 0.25); }
    }
    for (const s of piers) for (const k of [-1, 1]) { b.pier(CONC, s, 3.4, k * 6.8 - 3.2, k * 6.8 + 3.2, FOOT, b.road(s) - 3.75, { lean: [0.3, 0, 0], nose: 0.8 }); b.pier("concrete #9d978b", s, 6, k * 6.8 - 4.6, k * 6.8 + 4.6, FOOT, 1.2, { nose: 1.5 }); }
    for (const s of [a + 1, c - 1]) for (const k of [-1, 1]) b.pier(CONC, s, 3, k * 6.8 - 3.6, k * 6.8 + 3.6, FOOT, b.road(s) - 3.7);
    for (let s = a + 10; s < c; s += 36) for (const k of [-1, 1]) b.lamp("metal #b9bdb8", s, k * 12.7, 10, -k * 2.2);
  }, notes: "The road's line, height and width are measured from GUGiK's surface model, also on both approaches. The spans of 76.5, three times 90 and 76.5 m are published, and the changes of width in the model show where they start. The girders, the hanging paths, the piers' shape and all colors are estimated from published sizes and openly licensed photos." },

  "grota-roweckiego-bridge": { name: "Most gen. Stefana Grota-Roweckiego", building: "w368093110", line: "grota", width: 46, draw(b) {
    const G = "metal #8f9a9f", CONC = "concrete #b1aca1", H = 23, first = 14, spans = [75, 90, 90, 90, 120, 120, 60], piers = [first];
    for (const d of spans) piers.push(piers.at(-1) + d);
    slab(b, 0, b.long, H, "concrete #bab6ab", 0.6, "metal #9b9e9a", 2.2);
    // One steel box under each half of the road.
    for (const m of [-11.7, 11.7]) { b.run(G, 0, b.long, m + 4, m - 4, up(b, -0.6), up(b, -3.7), 14); for (const s of b.stops(3, b.long - 3, 7.5)) for (const e of [-1, 1]) { b.bar(G, [s, m + e * 4.05, b.road(s) - 0.7], [s, m + e * 4.05, b.road(s) - 3.6], 0.12, 0.25); b.bar(G, [s, m + e * 4, b.road(s) - 3], [s, m + e * 10.4, b.road(s) - 0.8], 0.22, 0.35); } }
    for (const s of piers.slice(1, -1)) for (const m of [-11.7, 11.7]) { b.pier(CONC, s, 3.2, m - 4.4, m + 4.4, FOOT, b.road(s) - 3.75, { nose: 1.2 }); b.pier("concrete #9d978b", s, 6.4, m - 6, m + 6, FOOT, 1.2, { nose: 1.6 }); }
    for (const s of [piers[0], piers.at(-1)]) b.pier(CONC, s, 4, -20, 20, FOOT, b.road(s) - 3.75);
    for (const k of [-1, 1]) b.rail("metal #a9b0b0", 0, b.long, k * (H - 0.12), 1.2, 3);
    for (let s = 18; s < b.long; s += 40) for (const k of [-1, 1]) b.lamp("metal #b9bdb8", s, k * 20.4, 11, -k * 2.4);
  }, notes: "The road's line, height and width are measured from GUGiK's surface model. The seven spans, 75, three times 90, twice 120 and 60 m, are published, and their start is estimated from where the river lies. The two steel boxes, the piers' shape and all colors are estimated, because no openly licensed photo was found." },

  "siekierkowski-bridge": { name: "Most Siekierkowski", building: "w362216407", line: "siekier", width: 30, draw(b) {
    const PALE = "concrete #cfccc2", ORANGE = "paint #e0602c", G = "metal #8d8f8b", CONC = "concrete #aca79b", H = 14.5, towers = [377, 626];
    slab(b, 0, b.long, H, "concrete #b7b3a8", 0.7, "concrete #96948c", 1.2);
    for (const k of [-1, 1]) { b.run(G, 0, b.long, k * 13.4, k * 12.8, up(b, -0.7), up(b, -2.8), 14); b.rail("metal #a5acab", 0, b.long, k * (H - 0.12), 1.2, 3); }
    b.cross(G, b.stops(2, b.long - 2, 5), -13, 13, up(b, -1.5), 0.35, 1.5);
    for (const t of towers) {
      // The legs lean inward up to the crossbar, and stand upright above it.
      const deck = b.road(t), mid = (h) => (h > 64 ? 12.7 : mix(21.5, 12.7, (h - FOOT) / (64 - FOOT))), ring = (h, k, d, w) => [[-d, -w], [d, -w], [d, w], [-d, w]].map(([x, y]) => b.p(t + x, k * mid(h) + y, h));
      for (const k of [-1, 1]) { b.g.skin(PALE, [ring(FOOT, k, 3, 2.1), ring(64, k, 2.6, 1.8), ring(96, k, 2.4, 1.7)]); b.g.skin("metal #9aa09e", [ring(96, k, 2.2, 1.5), ring(97, k, 2.2, 1.5)]); }
      b.run(PALE, t - 1.6, t + 1.6, 12, -12, 67.8, 64.4, 9); b.run(PALE, t - 1.6, t + 1.6, mid(deck - 5), -mid(deck - 5), deck - 3, deck - 6, 9);
      for (const k of [-1, 1]) b.pier(CONC, t, 9, k * 21.5 - 4.5, k * 21.5 + 4.5, FOOT, 1.4, { nose: 2 });
      // Seven cables to each side of every leg.
      for (let i = 0; i < 7; i++) for (const k of [-1, 1]) for (const side of [-1, 1]) {
        const s = t + side * mix(20, 116, i / 6), h = mix(66, 91.5, i / 6);
        b.bar(ORANGE, [mix(s, t, 0.035), k * 13.6, mix(b.road(s), h, 0.035)], [t + side * 2.3, k * 13, h], 0.3); b.bar("metal #e6e6e1", [s, k * 13.6, b.road(s) - 0.2], [mix(s, t, 0.035), k * 13.6, mix(b.road(s), h, 0.035)], 0.5);
      }
    }
    for (const s of [22, 68, 114, 160, 206, 252, 751, 796]) if (s < b.long) for (const k of [-1, 1]) b.pier(CONC, s, 2.2, k * 9 - 2, k * 9 + 2, FOOT, b.road(s) - 2.3, { nose: 0.8 });
    b.pier(CONC, 1, 3, -14, 14, FOOT, b.road(1) - 0.9); b.pier(CONC, b.long - 1, 3, -14, 14, FOOT, b.road(b.long) - 0.9);
    for (let s = 14; s < b.long; s += 40) if (towers.every((t) => abs(t - s) > 6)) for (const k of [-1, 1]) b.lamp("metal #b9bdb8", s, k * 12, 10, -k * 2.4);
  }, notes: "The road's line, height and width, both pylons and the outermost cables are measured from GUGiK's surface model. The main span of 250 m is published, and the seven cables in each fan are counted in openly licensed photos. The spots of the piers on land, the space between cables and all colors are estimated." },

  "magdalena-abakanowicz-footbridge": { name: "Most pieszo-rowerowy im. Magdaleny Abakanowicz", building: "w1248295177", line: "kladka", width: 12, draw(b) {
    const PALE = "metal #dcdcd6", CONC = "concrete #c5c1b7", list = [[0, 9], [15, 7.6], [55, 8.2], [85, 9], [105, 8], [165, 6.6], [205, 8], [265, 9.6], [290, 9], [309, 8], [330, 7], [390, 7]], half = (s) => { for (let i = 1; i < list.length; i++) if (s <= list[i][0]) return mix(list[i - 1][1], list[i][1], (s - list[i - 1][0]) / (list[i][0] - list[i - 1][0])) / 2; return 3.5; }, feet = [[3.7, 2.1], [77.8, 1.9], [158.5, 2.9], [269.6, 1.9], [337.7, 1.9]];
    // The girder is deepest over the piers and 1.3 m in the middle of a span. In the last span it thins evenly to 0.9 m.
    const deep = (s) => { if (s <= 3.7) return 2.1; if (s >= 337.7) return mix(1.9, 0.9, min(1, (s - 337.7) / (b.long - 337.7))); const i = feet.findIndex(([q], j) => s <= feet[j + 1][0]), [a, da] = feet[i], [c, dc] = feet[i + 1], t = (s - a) / (c - a); return 1.3 + ((t < 0.5 ? da : dc) - 1.3) * (1 - 2 * t) ** 2; };
    // A thin, bending ribbon of pale steel, on slender piers that open upward like a letter V.
    b.run("concrete #bdb8ac", 0, b.long, (s) => half(s) - 0.1, (s) => 0.1 - half(s), up(b, -0.2), up(b, -0.5), 6);
    for (const k of [-1, 1]) { b.run(PALE, 0, b.long, (s) => k * half(s), (s) => k * (half(s) - 0.35), up(b, 0.12), up(b, -0.6), 6); b.rail("metal #a8adab", 0, b.long, (s) => k * (half(s) - 0.15), 1.3, 2.4); }
    const w = (s) => half(s) - 0.05; let last = null;
    for (const s of b.stops(0, b.long, 6)) { const row = [b.p(s, w(s), b.road(s) - 0.5), b.p(s, 1.4, b.road(s) - 0.5 - deep(s)), b.p(s, -1.4, b.road(s) - 0.5 - deep(s)), b.p(s, -w(s), b.road(s) - 0.5)]; if (last) for (let i = 0; i < 3; i++) b.g.quad(PALE, last[i], last[i + 1], row[i + 1], row[i]); last = row; }
    for (const [s, m] of [[3.7, 0.2], [77.8, -2.8], [158.5, -1], [269.6, -4]]) { const h = b.road(s) - 0.5 - deep(s), c = m * 0.2; b.pier(CONC, s, 2.6, c - 2.2, c + 2.2, FOOT, 7, { nose: 1 }); for (const e of [-1, 1]) b.g.bar(CONC, b.p(s + e * 0.4, c, 6.6), b.p(s + e * 5, 0, b.road(s + e * 5) - 0.4 - deep(s + e * 5)), 2.2, 1); b.pier("concrete #a9a599", s, 9, c - 5.5, c + 5.5, FOOT, 1, { nose: 3 }); }
    b.pier(CONC, 337.7, 1.4, -1.6, 1.6, FOOT, b.road(337.7) - 2.3); b.pier(CONC, b.long - 1, 2, -3.2, 3.2, FOOT, b.road(b.long) - 0.6);
    for (let s = 12; s < b.long; s += 24) b.lamp("metal #c9ccc9", s, half(s) - 0.5, 4.2, -0.7);
  }, notes: "The deck's line, height and width are measured from GUGiK's surface model, and the piers' spots from OpenStreetMap. The girder's depth, from 1.3 m in the spans to 2.9 m over a pier, is published. The piers' shape, the railings, the lamps and all colors are estimated." },
};

export function drawn(id) {
  const o = BRIDGES[id]; if (!o) throw new Error(`${id} isn't one of ${Object.keys(BRIDGES).join(", ")}.`);
  const b = bridge(LINES[o.line]); o.draw(b);
  const line = [...(o.before ? LINES[o.before] : []), ...LINES[o.line]], ends = o.ends?.(b) ?? [LINES[o.line][0], LINES[o.line].at(-1)].map(([lat, lon]) => [lat, lon]);
  return { ...o, id, at: b.at, shape: b.g, road: { height: b.base, width: o.width, ends, along: line } };
}

const [folder, ...names] = process.argv.slice(2);
if (folder === "--save") writeFileSync(names[1], glb(drawn(names[0]).shape));
else if (folder) {
  const out = mkdtempSync(join(tmpdir(), "bridges-"));
  try {
    for (const id of names.length ? names : Object.keys(BRIDGES)) {
      const { name, building, at, shape: g, road, notes } = drawn(id), file = join(out, `${id}.glb`);
      writeFileSync(file, glb(g));
      await addLandmark(folder, file, { id, name, building, at, road, by: "pablo-mano", source: "https://www.geoportal.gov.pl/pl/dane/numeryczny-model-pokrycia-terenu-nmpt/", license: "ODbL-1.0", notes: `Drawn in code by site/scripts/art/vistula-bridges.mjs. ${notes}` }, console.log);
    }
  } finally { rmSync(out, { recursive: true }); }
}
