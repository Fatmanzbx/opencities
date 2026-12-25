// Tools for drawing large stone buildings: walls with real openings, ledges, columns and stones on a roof edge.
// A plan is a list of [east, north] corners in meters, counterclockwise seen from above.
import { ShapeUtils, Vector2 } from "three";
import { glb, round, shape } from "./tools.mjs";

const { PI, cos, sin, hypot, max } = Math;

/** A plan moved outward by `e` meters, or inward when `e` is below zero. */
export function grow(plan, e) {
  return plan.map((p, i) => {
    const a = plan.at(i - 1), b = plan[(i + 1) % plan.length], u = dir(a, p), v = dir(p, b), k = 1 + u[0] * v[0] + u[1] * v[1];
    return [p[0] + ((u[1] + v[1]) * e) / k, p[1] - ((u[0] + v[0]) * e) / k];
  });
}
const dir = (a, b) => { const l = hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
export const box = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
export const lift = (plan, y) => plan.map(([e, n]) => [e, y, -n]);

/** One side of a plan, seen from outside: `at(u, y, d)` is a point u meters right of its middle and d meters out. */
export function sides(plan) {
  return plan.map((a, i) => {
    const b = plan[(i + 1) % plan.length], t = dir(a, b), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    return { long: hypot(b[0] - a[0], b[1] - a[1]), out: [t[1], -t[0]], mid, at: (u, y, d = 0) => [mid[0] + t[0] * u + t[1] * d, y, -(mid[1] + t[1] * u - t[0] * d)] };
  });
}

export function masonry() {
  const s = shape(), pictures = [];
  const k = {
    s,
    /** An upright rectangle on a side. */
    pane(m, f, u0, u1, y0, y1, d) { s.quad(m, f.at(u0, y0, d), f.at(u1, y0, d), f.at(u1, y1, d), f.at(u0, y1, d)); },
    /** A block standing out from a side. */
    block(m, f, u0, u1, y0, y1, d0, d1) {
      k.pane(m, f, u0, u1, y0, y1, d1);
      s.quad(m, f.at(u1, y0, d1), f.at(u1, y0, d0), f.at(u1, y1, d0), f.at(u1, y1, d1));
      s.quad(m, f.at(u0, y0, d0), f.at(u0, y0, d1), f.at(u0, y1, d1), f.at(u0, y1, d0));
      s.quad(m, f.at(u0, y1, d1), f.at(u1, y1, d1), f.at(u1, y1, d0), f.at(u0, y1, d0));
      s.quad(m, f.at(u0, y0, d0), f.at(u1, y0, d0), f.at(u1, y0, d1), f.at(u0, y0, d1));
    },
    /** A wall with openings: { u0, u1, y0, y1, deep, arch, fill(hole, depth) }. */
    wall(m, f, u0, u1, y0, y1, d, holes = []) {
      holes = holes.filter((h) => h.u0 >= u0 - 1e-6 && h.u1 <= u1 + 1e-6 && h.y0 >= y0 - 1e-6 && h.y1 <= y1 + 1e-6);
      const cuts = (a, b, list) => [...new Set([a, b, ...list].map((v) => Math.round(v * 1000) / 1000))].sort((p, q) => p - q), ys = cuts(y0, y1, holes.flatMap((h) => [h.y0, h.y1]));
      // Rows between the edges of openings. In each, the wall runs from one opening to the next.
      for (let j = 0; j + 1 < ys.length; j++) {
        const y = (ys[j] + ys[j + 1]) / 2, row = holes.filter((h) => h.y0 < y && h.y1 > y).sort((a, b) => a.u0 - b.u0);
        let u = u0;
        for (const h of row) { if (h.u0 > u + 1e-3) k.pane(m, f, u, h.u0, ys[j], ys[j + 1], d); u = max(u, h.u1); }
        if (u1 > u + 1e-3) k.pane(m, f, u, u1, ys[j], ys[j + 1], d);
      }
      for (const h of holes) {
        const e = d - h.deep, r = (h.u1 - h.u0) / 2, c = (h.u0 + h.u1) / 2, top = h.arch ? h.y1 - r : h.y1, side = h.side ?? m;
        s.quad(side, f.at(h.u0, h.y0, d), f.at(h.u0, h.y0, e), f.at(h.u0, top, e), f.at(h.u0, top, d));
        s.quad(side, f.at(h.u1, h.y0, e), f.at(h.u1, h.y0, d), f.at(h.u1, top, d), f.at(h.u1, top, e));
        s.quad(side, f.at(h.u0, h.y0, d), f.at(h.u1, h.y0, d), f.at(h.u1, h.y0, e), f.at(h.u0, h.y0, e));
        if (h.arch) for (let i = 0; i < 10; i++) {
          const p = [i, i + 1].map((q) => { const a = PI - (q / 10) * PI; return [c + r * cos(a), top + r * sin(a)]; });
          s.quad(m, f.at(...p[0], d), f.at(...p[1], d), f.at(p[1][0], h.y1, d), f.at(p[0][0], h.y1, d));
          s.quad(side, f.at(...p[0], e), f.at(...p[1], e), f.at(...p[1], d), f.at(...p[0], d));
        } else s.quad(side, f.at(h.u0, top, e), f.at(h.u1, top, e), f.at(h.u1, top, d), f.at(h.u0, top, d));
        h.fill?.(h, e);
      }
    },
    /** A flat roof or floor over a plan. */
    lid(m, plan, y, down = false) {
      const flat = plan.map((p) => new Vector2(...p));
      for (const t of ShapeUtils.triangulateShape(flat, [])) { const [a, b, c] = t.map((i) => plan[i]), left = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0, [p, q, r] = lift(left !== down ? [a, b, c] : [a, c, b], y); s.tri(m, p, q, r); }
    },
    /** A ledge all around a plan. `steps` lists [meters out, height] from the bottom up. */
    ledge(m, plan, steps) { s.skin(m, steps.map(([e, y]) => lift(grow(plan, e), y)), { cap: false }); },
    /** Small blocks in a row along a side, such as those under a cornice. */
    row(m, f, u0, u1, pitch, wide, y0, y1, d0, d1) {
      const n = max(1, Math.round((u1 - u0) / pitch)), step = (u1 - u0) / n;
      for (let i = 0; i < n; i++) { const u = u0 + step * (i + 0.5); k.block(m, f, u - wide / 2, u + wide / 2, y0, y1, d0, d1); }
    },
    /** A round shape from [radius, height] steps. */
    turned(m, x, n, steps, sides = 12) { s.skin(m, steps.map(([r, y]) => round(max(r, 0.01), y, sides, x, -n)), { cap: steps.at(-1)[0] > 0.02 }); },
    square(m, x, n, steps, turn = 0) { s.skin(m, steps.map(([r, y]) => [225, 315, 45, 135].map((a) => { const b = ((a + turn) * PI) / 180; return [x + r * Math.SQRT2 * cos(b), y, -(n + r * Math.SQRT2 * sin(b))]; })), { cap: steps.at(-1)[0] > 0.02 }); },
    /** A picture on a side, around a middle, inside a list of [right, up] points in meters. `size` is how wide and tall the whole picture is. */
    picture(id, f, [u, y], d, points, size, turn = 0) {
      const c = cos(turn), e = sin(turn), p = pictures[id], at = points.map(([a, b]) => ({ xyz: f.at(u + a * c + b * e, y - a * e + b * c, d), uv: [a / size[0] + 0.5, 0.5 - b / size[1]] }));
      for (let i = 1; i + 1 < at.length; i++) for (const q of [at[0], at[i], at[i + 1]]) { p.position.push(...q.xyz); p.uv.push(...q.uv); }
    },
    /** A flat shape with a thickness, such as a gable. `points` lists [right, up] corners, counterclockwise seen from outside. */
    slab(m, f, points, d0, d1) {
      const flat = points.map((p) => new Vector2(...p));
      for (const t of ShapeUtils.triangulateShape(flat, [])) { const [a, b, c] = t.map((i) => points[i]), [p, q, r] = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0 ? [a, b, c] : [a, c, b]; s.tri(m, f.at(...p, d1), f.at(...q, d1), f.at(...r, d1)); s.tri(m, f.at(...p, d0), f.at(...r, d0), f.at(...q, d0)); }
      points.forEach((a, i) => { const b = points[(i + 1) % points.length]; s.quad(m, f.at(...a, d0), f.at(...b, d0), f.at(...b, d1), f.at(...a, d1)); });
    },
    /** A ledge along part of one side, open at its ends. `steps` lists [meters out, height] from the bottom up. */
    mould(m, f, u0, u1, steps) { for (let i = 0; i + 1 < steps.length; i++) { const [d, y] = steps[i], [e, z] = steps[i + 1]; s.quad(m, f.at(u0, y, d), f.at(u1, y, d), f.at(u1, z, e), f.at(u0, z, e)); } },
    /** A ring around a spot on a side, from [radius, meters out] steps that start at the outer edge. Angles in turns. */
    hoop(m, f, [u, y], steps, n = 48, from = 0, to = 1) {
      const at = ([r, d], i) => { const a = (from + ((to - from) * i) / n) * 2 * PI; return f.at(u + r * cos(a), y + r * sin(a), d); };
      for (let i = 0; i < n; i++) for (let j = 0; j + 1 < steps.length; j++) s.quad(m, at(steps[j], i), at(steps[j], i + 1), at(steps[j + 1], i + 1), at(steps[j + 1], i));
    },
    /** Takes `y` meters off the height of everything. */
    lower(y) { for (const list of [...s.sets.values(), ...pictures.map((p) => p.position)]) for (let i = 1; i < list.length; i += 3) list[i] -= y; },
    /** Turns everything counterclockwise seen from above. */
    turn(degrees) {
      s.turn(degrees);
      const a = (degrees * PI) / 180, c = cos(a), e = sin(a);
      for (const { position: p } of pictures) for (let i = 0; i < p.length; i += 3) [p[i], p[i + 2]] = [p[i] * c + p[i + 2] * e, p[i + 2] * c - p[i] * e];
    },
    /** Adds a PNG that is lit after dark. `surface` is what it is made of from far away, where no picture shows. */
    addPicture(png, surface = "stone") { return pictures.push({ png, surface, position: [], uv: [] }) - 1; },
    /** Everything as one .glb file. */
    save() { return withPictures(glb(s), pictures); },
  };
  return k;
}

/** Adds pictured triangles to a .glb file made by tools.mjs. */
function withPictures(file, pictures) {
  const long = file.readUInt32LE(12), g = JSON.parse(file.subarray(20, 20 + long).toString()), chunks = [file.subarray(28 + long)];
  let at = chunks[0].length;
  const add = (b) => { const pad = Buffer.alloc((4 - (b.length % 4)) % 4), view = g.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: b.length }) - 1; chunks.push(b, pad); at += b.length + pad.length; return view; };
  Object.assign(g, { images: [], textures: [] });
  for (const { png, surface, position, uv } of pictures) {
    if (!position.length) continue;
    const source = g.images.push({ mimeType: "image/png", bufferView: add(png) }) - 1, index = g.textures.push({ source }) - 1;
    const list = (v, type, n) => g.accessors.push({ bufferView: add(Buffer.from(new Float32Array(v).buffer)), componentType: 5126, count: v.length / n, type }) - 1;
    const material = g.materials.push({ name: surface, emissiveFactor: [1, 1, 1], pbrMetallicRoughness: { baseColorTexture: { index }, metallicFactor: 0 } }) - 1;
    g.meshes[0].primitives.push({ attributes: { POSITION: list(position, "VEC3", 3), TEXCOORD_0: list(uv, "VEC2", 2) }, material });
  }
  g.buffers[0].byteLength = at;
  let head = JSON.stringify(g); head += " ".repeat((4 - (Buffer.byteLength(head) % 4)) % 4);
  const u = (...v) => Buffer.from(new Uint32Array(v).buffer);
  return Buffer.concat([u(0x46546c67, 2, 28 + head.length + at, head.length, 0x4e4f534a), Buffer.from(head), u(at, 0x004e4942), ...chunks]);
}
