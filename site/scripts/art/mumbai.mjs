// Mumbai's landmarks: original shapes, drawn from published sizes and openly licensed photos on Wikimedia Commons.
// Run with: node site/scripts/art/mumbai.mjs OUT_FOLDER [name ...]
// Then put each on the map with npm run landmark. The commands are printed.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ShapeUtils, Vector2 } from "three";
import { glb, mix, rect, round, shape } from "./tools.mjs";

const { PI, cos, sin, max, hypot, floor } = Math;

/** The outline of a pointed arch, counterclockwise seen from the front: width, foot, and top. */
function pointed(x, w, y0, y1, n = 4) {
  const spring = max(y0, y1 - w * 0.72), side = (f) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [x + f * (w / 2) * (1 - t ** 1.7), mix(spring, y1, sin((t * PI) / 2))]; });
  return [[x - w / 2, y0], [x + w / 2, y0], ...side(1), ...side(-1).reverse().slice(1)];
}
/** A flat panel on a wall. The wall runs from `a` to `b`, given as [east, south], with its outside on the right. */
function panel(s, m, a, b, points, out) {
  const l = hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], at = ([u, y]) => [a[0] + d[0] * u - d[1] * out, y, a[1] + d[1] * u + d[0] * out];
  const clean = points.filter((p, i) => i === 0 || hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) > 0.01), flat = clean.map(([x, y]) => new Vector2(x, y));
  for (const t of ShapeUtils.triangulateShape(flat, [])) { const [p, q, r] = t.map((i) => clean[i]), turn = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); s.tri(m, ...(turn > 0 ? [p, q, r] : [p, r, q]).map(at)); }
}
/** Rows of arched windows with pale surrounds, along a wall. */
function rows(s, a, b, list, { pane = PANE, trim = PALE, edge = 1 } = {}) {
  const l = hypot(b[0] - a[0], b[1] - a[1]);
  for (const { y, h, w, pitch } of list) {
    const n = max(1, floor((l - edge * 2) / pitch)), room = (l - edge * 2) / n;
    if (room < w) continue;
    for (let i = 0; i < n; i++) { const x = edge + room * (i + 0.5); if (trim) panel(s, trim, a, b, pointed(x, w + 0.5, y - 0.2, y + h + 0.45), 0.1); panel(s, pane, a, b, pointed(x, w, y, y + h), 0.2); }
  }
}
/** A shape seen from the front and drawn out from north to south. */
function through(s, m, profile, z0, z1) {
  const flat = profile.map(([x, y]) => new Vector2(x, y)), at = ([x, y], z) => [x, y, z];
  for (const t of ShapeUtils.triangulateShape(flat, [])) {
    const [p, q, r] = t.map((i) => profile[i]), turn = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]), f = turn > 0 ? [p, q, r] : [p, r, q];
    s.tri(m, ...f.map((c) => at(c, z1))); s.tri(m, ...[...f].reverse().map((c) => at(c, z0)));
  }
  profile.forEach((p, i) => { const q = profile[(i + 1) % profile.length]; if (hypot(p[0] - q[0], p[1] - q[1]) > 0.01) s.quad(m, at(p, z1), at(p, z0), at(q, z0), at(q, z1)); });
}
/** A block with an arched way through it. */
function archway(s, m, x, w, top, z0, z1, open, foot, apex) {
  const a = pointed(x, open, 0, apex, 6), [, right, ...rest] = a;
  through(s, m, [[x - w / 2, foot], [x - open / 2, foot], ...rest.reverse(), [right[0], foot], [x + w / 2, foot], [x + w / 2, top], [x - w / 2, top]], z0, z1);
}
/** A pitched roof over a rectangle, with its ridge from east to west ("x") or north to south ("z"). */
function gable(s, wall, roof, x, z, w, d, eave, ridge, along, over = 0.4) {
  const [a, b, c, e] = rect(x, z, w + over, d + over, eave);
  if (along === "x") { const p = [a[0], ridge, z], q = [b[0], ridge, z]; s.quad(roof, a, b, q, p); s.quad(roof, c, e, p, q); s.tri(wall, b, c, q); s.tri(wall, e, a, p); }
  else { const p = [x, ridge, a[2]], q = [x, ridge, c[2]]; s.quad(roof, b, c, q, p); s.quad(roof, e, a, p, q); s.tri(wall, a, b, p); s.tri(wall, c, e, q); }
}
const oct = (r, y, x = 0, z = 0, n = 8) => round(r, y, n, x, z).map(([a, b, c]) => { const t = PI / n, u = a - x, v = c - z; return [x + u * cos(t) + v * sin(t), b, z + v * cos(t) - u * sin(t)]; });
const ring = (s, m, r, y0, y1, x, z, n = 8) => s.skin(m, [oct(r, y0, x, z, n), oct(r, y1, x, z, n)], { base: true });
const spike = (s, m, r, y0, y1, x, z, n = 8) => s.skin(m, [oct(r, y0, x, z, n), oct(r * 0.55, mix(y0, y1, 0.42), x, z, n), oct(r * 0.08, y1, x, z, n)], { base: true });
const dome = (s, m, r, y0, y1, x, z, n = 8, steps = 6) => s.skin(m, Array.from({ length: steps + 1 }, (_, i) => { const t = (i / steps) * (PI / 2) * 0.97; return oct(r * cos(t), y0 + (y1 - y0) * sin(t), x, z, n); }), { base: true });

const PANE = "paint #4a4540", PALE = "stone #d8cdb8", BASALT = "ashlar #c3aa84", BASALT2 = "stone #b0986f", MALAD = "ashlar #b98f60", KURLA = "ashlar #bd9864", TILES = "tile #a9604a", GREY = "stone #97897a", WHITE = "stone #e4dfd4";

const MAIN = {
  // 26 m high, with a 43.5 by 13.8 m plan from OpenStreetMap.
  "gateway-of-india"() {
    const s = shape();
    s.box(BASALT2, 0, 0, 44, 14.2, 0, 0.5);
    for (const f of [-1, 1]) {
      const x = f * 14.6;
      archway(s, BASALT, x, 14.2, 15.2, -6.8, 6.8, 3.2, 0.5, 7);
      // The carved screens above the side doors, and the way through from end to end.
      for (const e of [1, -1]) { const a = [x - e * 7.1, e * 6.8], b = [x + e * 7.1, e * 6.8]; panel(s, BASALT2, a, b, pointed(7.1, 6.4, 7.6, 13.2), 0.1); panel(s, "paint #6d5f4c", a, b, pointed(7.1, 5.4, 7.9, 12.7), 0.2); }
      const end = f > 0 ? [[21.7, 6.8], [21.7, -6.8]] : [[-21.7, -6.8], [-21.7, 6.8]];
      panel(s, BASALT2, ...end, pointed(6.8, 6.6, 0.5, 12), 0.1); panel(s, PANE, ...end, pointed(6.8, 4.6, 0.5, 9.6), 0.2);
      s.box(BASALT2, x + f * 0.4, 0, 15.4, 15.4, 15.2, 15.9);
      for (let i = 0; i < 12; i++) for (const e of [1, -1]) s.box(BASALT2, x - 6.6 + i * 1.2, e * 7.1, 0.4, 0.8, 13.9, 15.2);
      s.box(BASALT, x, 0, 13.6, 12.8, 15.9, 18.9); s.box(BASALT2, x, 0, 14.1, 13.3, 18.9, 19.5);
      dome(s, BASALT, 5.4, 19.5, 21.4, x, 0, 24, 5);
    }
    archway(s, BASALT, 0, 15, 18.4, -7.7, 7.7, 9.8, 0.5, 14.4);
    for (const e of [1, -1]) {
      for (let i = 0; i < 9; i++) s.box(BASALT2, -4.8 + i * 1.2, e * 8, 0.4, 0.8, 16.6, 18.4);
      panel(s, BASALT2, [-e * 5.6, e * 7], [e * 5.6, e * 7], [[0.8, 19.7], [10.4, 19.7], [10.4, 22], [0.8, 22]], 0.12);
    }
    s.box(BASALT2, 0, 0, 15.6, 16.8, 18.4, 19.2); s.box(BASALT, 0, 0, 13.4, 14, 19.2, 22.4); s.box(BASALT2, 0, 0, 13.9, 14.5, 22.4, 22.9);
    for (const f of [-1, 1]) for (const e of [-1, 1]) {
      const x = f * 7.5, z = e * 7.6;
      ring(s, BASALT2, 2.6, 0, 1.6, x, z); ring(s, BASALT, 2, 1.6, 18.4, x, z); ring(s, BASALT2, 2.4, 15.2, 15.9, x, z); ring(s, BASALT2, 2.5, 18.4, 19.2, x, z);
      ring(s, BASALT, 1.7, 19.2, 22.4, x, z); ring(s, BASALT2, 2, 22.4, 22.9, x, z); ring(s, BASALT, 1.35, 22.9, 24.5, x, z); ring(s, BASALT2, 1.75, 24.5, 24.7, x, z); dome(s, BASALT2, 1.5, 24.7, 26, x, z);
    }
    return { s: s.turn(38), at: [18.921963, 72.834563] };
  },
  // 280 feet high. The University gives 68 feet to the first gallery and 94 feet for the top stage.
  "rajabai-clock-tower"() {
    const s = shape(), sides = (r) => { const q = rect(0, 0, r, r, 0).map((p) => [p[0], p[2]]); return q.map((p, i) => [p, q[(i + 1) % 4]]); };
    s.box(KURLA, 0, 0, 10, 10, 0, 19.9);
    for (const [a, b] of sides(10)) { panel(s, PALE, a, b, pointed(5, 6.2, 0, 10.4), 0.1); panel(s, PANE, a, b, pointed(5, 5, 0, 9.6), 0.2); rows(s, a, b, [{ y: 12.2, h: 5.4, w: 1.5, pitch: 2.6 }], { edge: 1.8 }); }
    for (const f of [-1, 1]) for (const e of [-1, 1]) s.box(KURLA, f * 4.9, e * 4.9, 1.9, 1.9, 0, 19.9);
    s.box(PALE, 0, 0, 12, 12, 19.9, 20.4); s.box(PALE, 0, 0, 11.7, 11.7, 20.4, 21.4);
    s.box(KURLA, 0, 0, 9, 9, 21.4, 54.6);
    for (const f of [-1, 1]) for (const e of [-1, 1]) s.box(KURLA, f * 4.3, e * 4.3, 1.9, 1.9, 21.4, 54.6);
    for (const y of [28.7, 36.2]) s.box(PALE, 0, 0, 10.9, 10.9, y, y + 0.5);
    for (const [a, b] of sides(9)) {
      rows(s, a, b, [{ y: 23, h: 4.6, w: 1.2, pitch: 2.5 }, { y: 30, h: 5, w: 1.2, pitch: 2.5 }, { y: 37.8, h: 8, w: 1.5, pitch: 2.6 }], { edge: 1.7 });
      // The clock, under a pointed gable, over a balcony.
      panel(s, PALE, a, b, [[1.9, 48.6], [7.1, 48.6], [7.1, 51.2], [4.5, 57.4], [1.9, 51.2]], 0.95);
      panel(s, "lamp #efe7d2", a, b, Array.from({ length: 24 }, (_, i) => [4.5 + 1.9 * cos((i / 12) * PI), 51.2 + 1.9 * sin((i / 12) * PI)]), 1.1);
      panel(s, "paint #2f2c2a", a, b, [[4.4, 51.1], [4.6, 51.1], [4.6, 52.8], [4.4, 52.8]], 1.2); panel(s, "paint #2f2c2a", a, b, [[4.4, 51.1], [5.6, 50.5], [5.7, 50.7], [4.6, 51.3]], 1.2);
    }
    s.box(PALE, 0, 0, 6.2, 11.6, 46.8, 48.3); s.box(PALE, 0, 0, 11.6, 6.2, 46.8, 48.3);
    s.box(PALE, 0, 0, 11, 11, 54.6, 55.4); s.box(PALE, 0, 0, 10.6, 10.6, 55.4, 56.7);
    for (const f of [-1, 1]) for (const e of [-1, 1]) ring(s, PALE, 1.7, 53.4, 57, f * 4.6, e * 4.6);
    ring(s, PALE, 4, 56.7, 68.4, 0, 0);
    const o = oct(4, 0).map((p) => [p[0], p[2]]);
    o.forEach((a, i) => { const b = o[(i + 1) % 8], l = hypot(b[0] - a[0], b[1] - a[1]); panel(s, PANE, a, b, pointed(l / 2, 1.7, 58, 66), 0.15); panel(s, PALE, a, b, [[0.3, 67.4], [l - 0.3, 67.4], [l / 2, 71.5]], 0.25); spike(s, PALE, 0.55, 64, 72.6, a[0] * 1.1, a[1] * 1.1, 4); s.box(PALE, a[0] * 1.1, a[1] * 1.1, 0.7, 0.7, 56.7, 64.6); });
    s.skin(PALE, [[3.6, 68.4], [2.5, 71.5], [1.5, 75.5], [0.8, 79.5], [0.45, 82], [0.12, 85.34]].map(([r, y]) => oct(r, y)));
    ring(s, PALE, 0.8, 81.2, 81.9, 0, 0);
    return { s, at: [18.929666, 72.830037] };
  },
  // The plan is OpenStreetMap's. No source for the heights was found, so they are read from a photo, scaled by the width of the courtyard.
  "csmt"() {
    const s = shape(), Z = 4.1, wing = { x: -11.5, w: 51, d: 25.9 };
    const face = (x, z, w, d, list, o) => { const q = rect(x, z, w, d, 0).map((p) => [p[0], p[2]]); q.forEach((p, i) => rows(s, p, q[(i + 1) % 4], list, o)); };
    const floors = [{ y: 1, h: 4, w: 2.2, pitch: 4 }, { y: 7.6, h: 3.8, w: 1.7, pitch: 3.2 }, { y: 13.4, h: 3.2, w: 1.5, pitch: 2.8 }];
    // The range behind the courtyard, with arcades on every floor, and the offices behind it.
    s.box(MALAD, 5.3, Z, 17.8, 51.8, 0, 15); face(5.3, Z, 17.8, 51.8, [{ y: 1, h: 4, w: 2.8, pitch: 3.9 }, { y: 6.6, h: 3.4, w: 2.3, pitch: 3.2 }, { y: 11.2, h: 2.6, w: 1.6, pitch: 2.4 }]);
    gable(s, MALAD, TILES, 5.3, Z, 17.8, 51.8, 15, 20, "z");
    s.box(MALAD, 25.5, Z, 22.6, 103.6, 0, 14); s.box(GREY, 25.5, Z, 23, 104, 14, 14.6); face(25.5, Z, 22.6, 103.6, [{ y: 1, h: 4, w: 2.4, pitch: 4.4 }, { y: 7.6, h: 3.6, w: 1.7, pitch: 3.6 }]);
    for (const y of [5.9, 10.5]) s.box(PALE, 5.3, Z, 18.2, 52.2, y, y + 0.35);
    for (const f of [-1, 1]) {
      const z = Z + f * (25.9 + wing.d / 2);
      s.box(MALAD, wing.x, z, wing.w, wing.d, 0, 20.5); face(wing.x, z, wing.w, wing.d, floors);
      for (const y of [6.3, 12.3, 18.2]) s.box(PALE, wing.x, z, wing.w + 0.5, wing.d + 0.5, y, y + 0.4);
      s.box(GREY, wing.x, z, wing.w + 0.8, wing.d + 0.8, 20.2, 20.7);
      gable(s, MALAD, TILES, wing.x, z, wing.w, wing.d, 20.7, 28.5, "x");
      // The street gable with its round window, and a tower beside it on the courtyard's corner.
      const g = z + f * 3, gx = wing.x - wing.w / 2;
      s.box(MALAD, gx, g, 1.6, 15, 0, 20.7); gable(s, MALAD, MALAD, gx, g, 1.6, 15, 20.7, 30, "x", 0);
      { const a = [gx - 0.8, g - 7.5], b = [gx - 0.8, g + 7.5], y = 20.7; for (let i = 0; i < 6; i++) { const w = 15 * (1 - i / 6); s.box(MALAD, gx, g, 1.6, w, y + i * 1.5, y + (i + 1) * 1.5); }
        panel(s, PALE, a, b, Array.from({ length: 20 }, (_, i) => [7.5 + 2.4 * cos((i / 10) * PI), 22.8 + 2.4 * sin((i / 10) * PI)]), 0.12); panel(s, PANE, a, b, Array.from({ length: 20 }, (_, i) => [7.5 + 1.9 * cos((i / 10) * PI), 22.8 + 1.9 * sin((i / 10) * PI)]), 0.22); rows(s, a, b, floors, {}); }
      spike(s, GREY, 0.8, 29.6, 32, gx, g, 4);
      const tx = gx + 3.6, tz = Z + f * (25.9 + 3.6);
      s.box(MALAD, tx, tz, 8.6, 8.6, 0, 28); face(tx, tz, 8.6, 8.6, [...floors, { y: 20.8, h: 4.8, w: 1.7, pitch: 2.8 }], { edge: 1.4 });
      for (const y of [6.3, 12.3, 19.4, 27.6]) s.box(PALE, tx, tz, 9.2, 9.2, y, y + 0.5);
      spike(s, GREY, 3.4, 28, 37.5, tx, tz); for (const a of [-1, 1]) for (const b of [-1, 1]) { ring(s, MALAD, 0.9, 20, 29.4, tx + a * 4, tz + b * 4); spike(s, GREY, 1, 29.4, 33.4, tx + a * 4, tz + b * 4); }
      // The domed stair turrets in the courtyard's inner corners.
      const cx = -4.6, cz = Z + f * 24.4;
      ring(s, MALAD, 4.2, 0, 21, cx, cz, 12); ring(s, PALE, 4.6, 20.6, 21.3, cx, cz, 12); for (const y of [6.3, 12.3]) ring(s, PALE, 4.45, y, y + 0.4, cx, cz, 12);
      const o = oct(4.2, 0, cx, cz, 12).map((p) => [p[0], p[2]]); o.forEach((a, i) => rows(s, a, o[(i + 1) % 12], [{ y: 2, h: 3.4, w: 0.9, pitch: 1.6 }, { y: 7.8, h: 3.6, w: 0.9, pitch: 1.6 }, { y: 14, h: 4.6, w: 0.9, pitch: 1.6 }], { edge: 0.25, trim: null }));
      dome(s, GREY, 4.1, 21.3, 25.8, cx, cz, 12); spike(s, GREY, 0.5, 25.6, 28.2, cx, cz, 6);
      // Dormers along the red roof.
      for (const k of [8.8, 13.4, 18]) { s.box(MALAD, -2, Z + f * k, 1.2, 1.5, 15, 17); gable(s, MALAD, GREY, -2, Z + f * k, 1.2, 1.5, 17, 18.4, "x", 0.2); }
    }
    // The entrance block with its clock.
    s.box(MALAD, -5, Z, 15.4, 13, 0, 19.6);
    { const a = [-12.7, Z - 6.5], b = [-12.7, Z + 6.5]; panel(s, PALE, a, b, pointed(6.5, 5.4, 0, 7.4), 0.1); panel(s, PANE, a, b, pointed(6.5, 4.4, 0, 6.8), 0.2); rows(s, a, b, [{ y: 8.4, h: 3.4, w: 1.5, pitch: 2.4 }, { y: 13.2, h: 2.8, w: 1.4, pitch: 2.4 }]);
      gable(s, MALAD, TILES, -5, Z, 15.4, 13, 19.6, 25.4, "x", 0.2);
      const disc = (r) => Array.from({ length: 24 }, (_, i) => [6.5 + r * cos((i / 12) * PI), 20 + r * sin((i / 12) * PI)]); panel(s, PALE, a, b, disc(2), 0.2); panel(s, "lamp #efe7d2", a, b, disc(1.6), 0.3); panel(s, "paint #2f2c2a", a, b, [[6.4, 20], [6.6, 20], [6.6, 21.4], [6.4, 21.4]], 0.4); panel(s, "paint #2f2c2a", a, b, [[6.4, 19.9], [7.5, 19.5], [7.5, 19.7], [6.5, 20.1]], 0.4); }
    for (const e of [-1, 1]) { ring(s, MALAD, 1.4, 0, 22.6, -12.3, Z + e * 6.3); ring(s, PALE, 1.7, 22.2, 22.8, -12.3, Z + e * 6.3); spike(s, GREY, 1.4, 22.8, 28, -12.3, Z + e * 6.3); }
    // The eight-sided drum, the ribbed dome and the statue of Progress, 14 feet tall.
    const dx = -3.6, R = 7.2;
    ring(s, MALAD, R, 0, 33.4, dx, Z); ring(s, PALE, R + 0.5, 23.4, 24, dx, Z); ring(s, PALE, R + 0.5, 33, 33.7, dx, Z);
    const o = oct(R, 0, dx, Z).map((p) => [p[0], p[2]]);
    o.forEach((a, i) => { const b = o[(i + 1) % 8]; rows(s, a, b, [{ y: 25, h: 6.6, w: 1.4, pitch: 2.1 }], { edge: 0.6 });
      const l = hypot(b[0] - a[0], b[1] - a[1]); panel(s, MALAD, a, b, [[0.6, 33.4], [l - 0.6, 33.4], [l / 2, 36.4]], 0.3);
      const p = [dx + (a[0] - dx) * 1.05, Z + (a[1] - Z) * 1.05]; ring(s, MALAD, 0.8, 20, 34.4, ...p); spike(s, GREY, 0.85, 34.4, 37.6, ...p); });
    dome(s, GREY, 6.7, 33.7, 39.5, dx, Z, 8, 8);
    // Its eight ribs.
    for (let k = 0; k < 8; k++) { const t = ((k + 0.5) / 4) * PI, at = (i) => { const q = (i / 8) * (PI / 2) * 0.97; return [dx + 6.85 * cos(q) * cos(t), 33.7 + 5.95 * sin(q), Z - 6.85 * cos(q) * sin(t)]; }; for (let i = 0; i < 8; i++) s.bar(PALE, at(i), at(i + 1), 0.45); }
    ring(s, PALE, 1.1, 39.3, 40.1, dx, Z);
    s.skin(WHITE, [[0.75, 40.1], [0.6, 41.6], [0.62, 42.8], [0.25, 43.2]].map(([r, y]) => oct(r, y, dx, Z))); dome(s, WHITE, 0.32, 43.1, 43.7, dx, Z, 8, 3); s.bar(WHITE, [dx - 0.3, 42.7, Z - 0.5], [dx - 0.5, 44.4, Z - 0.8], 0.22);
    return { s: s.turn(5.6), at: [18.9399, 72.8354] };
  },
};

const [out, ...names] = process.argv.slice(2);
if (!out) { console.log("Say where the .glb files go."); process.exit(1); }
mkdirSync(out, { recursive: true });
for (const name of names.length ? names : Object.keys(MAIN)) {
  const { s, at } = MAIN[name]();
  let count = 0, tall = 0; for (const p of s.sets.values()) { count += p.length / 9; for (let i = 1; i < p.length; i += 3) tall = max(tall, p[i]); }
  writeFileSync(join(out, `${name}.glb`), glb(s));
  console.log(`${name}: ${count} triangles, ${tall.toFixed(1)} m, --at "${at.map((v) => v.toFixed(6)).join(", ")}"`);
}
