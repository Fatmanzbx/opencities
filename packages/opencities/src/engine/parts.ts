import * as THREE from "three";
import { CONTRIBUTED } from "./data.ts";
import { BAY, facadeOf, pairs, rollOf } from "./facades.ts";
import { footing, type Ground } from "./hills.ts";
import { FACADE } from "./shaders.ts";

/** One real section of a building, as OpenStreetMap or a contributor describes it. Heights are half meters. */
export type Part = [top: number, base: number, roof: number, rise: number, turn: number, look: number, wall: string, roofColor: string, group: number, id: string | 0, ...ring: number[]];
const ROOF = { point: 1, dome: 2, gable: 3, slope: 4, mansard: 5 };
/** Moves the chosen sides of an outline inward. Null when it is too narrow for that. */
export function setBack(ring: THREE.Vector2[], free: boolean[], by: number) {
  const n = ring.length, sides = ring.map((a, i) => { const d = ring[(i + 1) % n].clone().sub(a).normalize(), k = free[i] ? by : 0; return { d, p: new THREE.Vector2(a.x - d.y * k, a.y + d.x * k) }; });
  const deck = ring.map((a, i) => {
    const s = sides[(i + n - 1) % n], t = sides[i], turn = s.d.cross(t.d);
    // Where two sides run on in one line, the corner just moves with them.
    if (Math.abs(turn) < 0.12) return t.p.clone();
    const k = t.p.clone().sub(s.p).cross(t.d) / turn, q = s.p.clone().addScaledVector(s.d, k);
    return q.distanceTo(a) > by * 4 ? t.p.clone() : q;
  });
  // A side that turned around means two slopes met, so that corner stays where it was.
  for (let again = 0; again < 3; again++) deck.forEach((q, i) => { const j = (i + 1) % n; if (deck[j].clone().sub(q).dot(sides[i].d) < -0.05) { deck[i] = ring[i].clone(); deck[j] = ring[j].clone(); } });
  return THREE.ShapeUtils.area(deck) < THREE.ShapeUtils.area(ring) * 0.3 ? null : deck;
}
const LOOKS = [null, FACADE.glass, FACADE.ribbon, FACADE.plain, FACADE.punched];

/** Gives small, simple, low buildings a pitched tile roof. Typical of the place, not recorded for each building. */
export function pitched(buildings: [id: string | 0, height: number, ...ring: number[]][], tiles: string[]) {
  const flat: typeof buildings = [], tiled: Part[] = [];
  buildings.forEach((b, index) => {
    const [id, height, ...numbers] = b, ring = pairs(numbers), area = Math.abs(THREE.ShapeUtils.area(ring));
    let long = 0, along = new THREE.Vector2(1, 0);
    ring.forEach((a, i) => { const d = ring[(i + 1) % ring.length].clone().sub(a), l = d.length(); if (l > long) [long, along] = [l, d.divideScalar(l)]; });
    const span = (axis: THREE.Vector2) => { const at = ring.map((p) => p.dot(axis)); return Math.max(...at) - Math.min(...at); };
    const [l, w] = [span(along), span(new THREE.Vector2(-along.y, along.x))], narrow = Math.min(l, w);
    // A ridge only fits an outline close to a rectangle.
    if (height > 20 || area > 1100 || narrow > 26 || area < l * w * 0.78 || rollOf(index, 7) > 0.85) return void flat.push(b);
    const rise = Math.round(Math.min(3.4, narrow * 0.2) * 2);
    tiled.push([height + rise, 0, ROOF.point, rise, 0, 0, "", tiles[Math.floor(rollOf(index, 8) * tiles.length)], 100_000 + index, id, ...numbers]);
  });
  return { flat, tiled };
}

/** A list of numbers for the graphics card that doubles its room when full. Much faster than a plain list for millions of numbers. */
class Numbers {
  list = new Float32Array(1 << 16);
  size = 0;
  push(a: number, b: number, c?: number, d?: number) {
    if (this.size + 4 > this.list.length) { const more = new Float32Array(this.list.length * 2); more.set(this.list); this.list = more; }
    this.list[this.size++] = a;
    this.list[this.size++] = b;
    if (c !== undefined) this.list[this.size++] = c;
    if (d !== undefined) this.list[this.size++] = d;
  }
  done() { return this.list.slice(0, this.size); }
}

type Spot = readonly [x: number, y: number, up: number];

/** Real setbacks, tapers, domes and spires, in their real colors where someone recorded them. */
export function partGeometry(parts: Part[], known: (id: string | 0) => number, ground: Ground, glass?: number) {
  const position = new Numbers(), normal = new Numbers(), wall = new Numbers(), build = new Numbers(), paint = new Numbers();
  const index: number[] = [];
  let corners = 0;
  /** Two triangles of one wall share corners, so a big city takes a third less memory. */
  const seen = (x: number, y: number, z: number, n: number[], u: number, v: number, color: number[], first: number) => {
    const p = position.list, m = normal.list, w = wall.list, c = paint.list, f = Math.fround;
    for (let i = corners - 1; i >= Math.max(first, corners - 4); i--) {
      const k = i * 3;
      if (p[k] === f(x) && p[k + 1] === f(y) && p[k + 2] === f(z) && w[i * 2] === f(u) && w[i * 2 + 1] === f(v) && m[k] === f(n[0]) && m[k + 1] === f(n[1]) && m[k + 2] === f(n[2]) && c[k] === f(color[0]) && c[k + 1] === f(color[1]) && c[k + 2] === f(color[2])) return i;
    }
    return -1;
  };
  const tops = new Map<number, number>();
  for (const p of parts) tops.set(p[8], Math.max(tops.get(p[8]) ?? 0, p[0] / 2));

  // Sections of one building share its footing, or they would step apart on a slope.
  const outlines = new Map<number, THREE.Vector2[]>(), feet = new Map<number, ReturnType<typeof footing>>();
  // Contributed towers don't count, so adding one never moves the building.
  for (const p of parts) if (p[8] < CONTRIBUTED || !p[1]) outlines.set(p[8], [...(outlines.get(p[8]) ?? []), ...pairs(p.slice(10) as number[])]);
  for (const p of parts) if (!outlines.has(p[8])) outlines.set(p[8], pairs(p.slice(10) as number[]));
  for (const [group, ring] of outlines) feet.set(group, footing(ground, ring));

  for (const [top2, base2, roof, rise2, turn, look, wallColor, roofColor, group, id, ...flat] of parts) {
    const { foot, rise: lift } = feet.get(group)!;
    const ring = pairs(flat), top = top2 / 2 + lift, base = base2 ? base2 / 2 + lift : 0, rise = rise2 / 2, eaves = top - rise;
    // Nobody recorded glass, so anything short of a tower, or with a wall color, gets windows in a wall. Pyramid towers have tall piers.
    const guess = facadeOf(tops.get(group)!, rollOf(group, 5), glass), likely = rise > 60 ? FACADE.piers : guess !== FACADE.glass ? guess : tops.get(group)! < 80 ? FACADE.punched : wallColor ? FACADE.piers : guess;
    const facade = LOOKS[look] ?? likely;
    const kind = known(id);
    const about = [(group * 7.31) % 97, kind, facade, top];
    const rgb = (c: string) => (c ? new THREE.Color(c).toArray() : [-1, -1, -1]);
    const wallPaint = rgb(wallColor), roofPaint = roofColor ? rgb(roofColor) : roof ? wallPaint : [-1, -1, -1];
    const first = corners;
    const put = ([x, y, up]: Spot, n: number[], u: number, v: number, color: number[]) => {
      const same = seen(x, up + foot, -y, n, u, v, color, first);
      index.push(same < 0 ? corners++ : same);
      if (same >= 0) return;
      position.push(x, up + foot, -y);
      normal.push(n[0], n[1], n[2]);
      wall.push(u, v);
      build.push(about[0], about[1], about[2], about[3]);
      paint.push(color[0], color[1], color[2]);
    };
    const c = ring.reduce((m, p) => m.add(p), new THREE.Vector2()).divideScalar(ring.length);

    /** A sloping face. A steep one on a tall building is really a wall, so it has windows. */
    const face = (a: Spot, b: Spot, d: Spot) => {
      const n = new THREE.Vector3(b[0] - a[0], b[2] - a[2], a[1] - b[1]).cross(new THREE.Vector3(d[0] - a[0], d[2] - a[2], a[1] - d[1]));
      if (n.lengthSq() < 1e-6) return;
      n.normalize();
      const away = n.x * ((a[0] + b[0] + d[0]) / 3 - c.x) - n.z * ((a[1] + b[1] + d[1]) / 3 - c.y);
      if (Math.abs(n.y) > 0.02 ? n.y < 0 : away < 0) n.negate();
      const steep = n.y < 0.5 && rise > 12 && roof !== ROOF.dome && facade !== FACADE.plain;
      const side = Math.hypot(n.x, n.z) || 1;
      for (const p of [a, b, d]) put(p, [n.x, n.y, n.z], steep ? (p[0] * -n.z - p[1] * n.x) / side / BAY[facade] : 0, steep ? p[2] : -1, steep ? wallPaint : roofPaint);
    };
    const cover = (points: THREE.Vector2[], up: (p: THREE.Vector2) => number) => {
      if (points.length < 3) return;
      for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(points, [])) face([points[i].x, points[i].y, up(points[i])], [points[j].x, points[j].y, up(points[j])], [points[k].x, points[k].y, up(points[k])]);
    };

    // The longest wall sets which way a ridge runs.
    let along = new THREE.Vector2(1, 0), longest = 0;
    ring.forEach((a, i) => { const d = ring[(i + 1) % ring.length].clone().sub(a), l = d.length(); if (l > longest) [longest, along] = [l, d.divideScalar(l)]; });
    const reach = (axis: THREE.Vector2) => { const at = ring.map((p) => p.dot(axis)); return [Math.min(...at), Math.max(...at)]; };
    let across = new THREE.Vector2(-along.y, along.x);
    if ((reach(across)[1] - reach(across)[0] > reach(along)[1] - reach(along)[0]) !== (turn === 1 && roof === ROOF.gable)) [along, across] = [across, along];

    let outline = ring;
    let upTo: (p: THREE.Vector2) => number = () => eaves;
    if (roof === ROOF.slope) {
      const bearing = (turn * Math.PI) / 180, down = new THREE.Vector2(Math.sin(bearing), Math.cos(bearing)), [low, high] = reach(down);
      upTo = (p) => eaves + (rise * (high - p.dot(down))) / (high - low || 1);
      cover(ring, upTo);
    } else if (roof === ROOF.gable) {
      const [low, high] = reach(across), ridge = (low + high) / 2, half = (high - low) / 2 || 1, off = (p: THREE.Vector2) => p.dot(across) - ridge;
      upTo = (p) => eaves + rise * (1 - Math.min(1, Math.abs(off(p)) / half));
      // Split the outline where the ridge crosses it, so both slopes stay flat.
      outline = ring.flatMap((a, i) => { const b = ring[(i + 1) % ring.length], p = off(a), q = off(b); return p * q < -1e-6 ? [a, a.clone().lerp(b, p / (p - q))] : [a]; });
      for (const s of [1, -1]) cover(outline.filter((p) => off(p) * s > -1e-3), upTo);
    } else if (roof === ROOF.point) {
      const [l0, l1] = reach(along), [w0, w1] = reach(across), long = (l1 - l0) / 2, wide = (w1 - w0) / 2, ridge = long > wide * 1.4 ? long - wide : 0;
      const tip = (p: THREE.Vector2): Spot => {
        if (!ridge) return [c.x, c.y, top];
        const q = along.clone().multiplyScalar((l0 + l1) / 2 + Math.max(-ridge, Math.min(ridge, p.dot(along) - (l0 + l1) / 2))).add(across.clone().multiplyScalar((w0 + w1) / 2));
        return [q.x, q.y, top];
      };
      ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], ta = tip(a), tb = tip(b); face([a.x, a.y, eaves], [b.x, b.y, eaves], tb); face([a.x, a.y, eaves], tb, ta); });
    } else if (roof === ROOF.mansard) {
      // Steep on the sides that face a street or courtyard, with nearly flat metal above. Walls shared with a neighbor go straight up.
      const free = ring.map((_, i) => Math.floor(turn / 2 ** i) % 2 === 0), deck = setBack(ring, free, rise * 0.45);
      if (deck) {
        upTo = () => eaves;
        ring.forEach((a, i) => {
          const j = (i + 1) % ring.length, b = ring[j], p = deck[i], q = deck[j], len = a.distanceTo(b);
          if (len < 0.01) return;
          const out = [(b.y - a.y) / len, 0, (b.x - a.x) / len], n = free[i] ? [out[0] * 0.9, 0.42, out[2] * 0.9] : out;
          // The lowest attic floor has windows, like the walls under it.
          for (const [s, up, u] of [[a, eaves, 0], [b, eaves, len], [q, top, len], [a, eaves, 0], [q, top, len], [p, top, 0]] as const) put([s.x, s.y, up], n, u / BAY[facade], free[i] ? up : -1, roofPaint);
        });
        for (const t of THREE.ShapeUtils.triangulateShape(deck, [])) for (const i of t) put([deck[i].x, deck[i].y, top], [0, 1, 0], 0, -1, roofPaint);
      } else {
        upTo = () => top;
        for (const t of THREE.ShapeUtils.triangulateShape(ring, [])) for (const i of t) put([ring[i].x, ring[i].y, top], [0, 1, 0], 0, -1, roofPaint);
      }
    } else if (roof === ROOF.dome) {
      const at = (p: THREE.Vector2, k: number): Spot => { const t = (k / 7) * (Math.PI / 2), q = c.clone().lerp(p, Math.cos(t)); return [q.x, q.y, eaves + rise * Math.sin(t)]; };
      for (let k = 0; k < 7; k++) ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; face(at(a, k), at(b, k), at(b, k + 1)); face(at(a, k), at(b, k + 1), at(a, k + 1)); });
    } else {
      // A flat roof sits a little below the top of a wide wall.
      const deck = top - base > 6 && longest > 9 && facade !== FACADE.plain ? top - 1 : top;
      for (const t of THREE.ShapeUtils.triangulateShape(ring, [])) for (const i of t) put([ring[i].x, ring[i].y, deck], [0, 1, 0], 0, -1, roofPaint);
    }

    let bays = 0;
    outline.forEach((a, i) => {
      const b = outline[(i + 1) % outline.length], len = a.distanceTo(b);
      if (len < 0.01) return;
      const n = [(b.y - a.y) / len, 0, (b.x - a.x) / len], whole = len > BAY[facade] * 1.5, from = whole ? Math.ceil(bays) : bays;
      const to = from + (whole ? Math.round(len / BAY[facade]) : len / BAY[facade]);
      const [ha, hb] = [upTo(a), upTo(b)];
      for (const [p, up, u] of [[a, base, from], [b, base, to], [b, hb, to], [a, base, from], [b, hb, to], [a, ha, from]] as const) put([p.x, p.y, up], n, u, up, wallPaint);
      bays = to;
    });
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, size] of [["position", position, 3], ["normal", normal, 3], ["aWall", wall, 2], ["aBuild", build, 4], ["aPaint", paint, 3]] as const) g.setAttribute(name, new THREE.BufferAttribute(list.done(), size));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(index), 1));
  return g;
}
