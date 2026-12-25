import * as THREE from "three";
import { CONTRIBUTED } from "./data.ts";
import { pairs } from "./facades.ts";
import type { Part } from "./parts.ts";

/** A contributed building with more triangles than this shows all of its detail only up close. */
export const HEAVY = 5000;
/** About how many triangles its simple version may have, which everyone sees from farther away. A 3D model's light version has up to 5,000. */
export const SIMPLE = 4000;
/** A detailed building made of sections. Its file is named after its map id. */
export type Heavy = [group: number, id: string, triangles: number];

const DOME = 2, POINT = 1;
/** About how many triangles a section takes: its walls, then its roof. A dome has seven rings. */
export const trianglesOf = (part: Part) => { const n = (part.length - 10) / 2; return n * 2 + (part[2] === DOME ? n * 14 : part[2] === POINT ? n * 2 : n); };
const count = (parts: Part[]) => parts.reduce((n, p) => n + trianglesOf(p), 0);

/** An outline without the corners that stand out less than `by`, in half meters. */
function thin(ring: number[], by: number) {
  const at = pairs(ring).map((p) => p.multiplyScalar(2)), far = at.reduce((b, p, i) => (p.distanceTo(at[0]) > at[b].distanceTo(at[0]) ? i : b), 0), keep = new Set([0, far]), line = new THREE.Line3(), on = new THREE.Vector3();
  const walk = (a: number, b: number) => {
    line.set(new THREE.Vector3(at[a].x, at[a].y, 0), new THREE.Vector3(at[b % at.length].x, at[b % at.length].y, 0));
    let most = by, which = -1;
    for (let i = a + 1; i < b; i++) { const p = new THREE.Vector3(at[i].x, at[i].y, 0), d = p.distanceTo(line.closestPointToPoint(p, true, on)); if (d > most) { most = d; which = i; } }
    if (which < 0) return;
    keep.add(which); walk(a, which); walk(which, b);
  };
  walk(0, far); walk(far, at.length);
  if (keep.size < 3) return ring;
  const out = [...keep].sort((a, b) => a - b).flatMap((i) => [ring[i * 2], ring[i * 2 + 1]]), area = (r: number[]) => THREE.ShapeUtils.area(pairs(r)), was = area(ring), now = area(out);
  // An outline that folded over itself, or lost much of its ground, stays as it was.
  return was * now > 0 && Math.abs(now) > Math.abs(was) * 0.7 ? out : ring;
}
/** Joins small sections that are close together and look the same, so nothing goes missing. `cell` is in half meters. */
function join(parts: Part[], cell: number): Part[] {
  const groups = new Map<string, Part[]>(), at = (v: number) => Math.floor(v / cell);
  parts.forEach((p, i) => {
    const box = new THREE.Box2().setFromPoints(pairs(p.slice(10) as number[])), size = box.getSize(new THREE.Vector2()), c = box.getCenter(new THREE.Vector2());
    const key = Math.max(size.x, size.y) * 2 > cell ? String(i) : [p[5], p[6], p[7], at(c.x * 2), at(c.y * 2), at(p[0]), at(p[1])].join();
    const g = groups.get(key); if (g) g.push(p); else groups.set(key, [p]);
  });
  return [...groups.values()].map((g) => {
    if (g.length === 1) return g[0];
    const points = g.flatMap((p) => pairs(p.slice(10) as number[])).sort((a, b) => a.x - b.x || a.y - b.y), side = (list: THREE.Vector2[]) => list.reduce<THREE.Vector2[]>((out, p) => { while (out.length > 1 && out[out.length - 1].clone().sub(out[out.length - 2]).cross(p.clone().sub(out[out.length - 1])) <= 0) out.pop(); out.push(p); return out; }, []).slice(0, -1);
    const around = [...side(points), ...side([...points].reverse())], areas = g.map((p) => Math.abs(THREE.ShapeUtils.area(pairs(p.slice(10) as number[]))) || 0.01), all = areas.reduce((a, b) => a + b, 0);
    if (around.length < 3) return g[0];
    // One flat top at the usual height of the pieces' sloping ones.
    const top = g.reduce((n, p, i) => n + (p[0] - p[3] / 2) * areas[i], 0) / all, base = Math.min(...g.map((p) => p[1]));
    return [Math.max(base + 1, Math.round(top * 10) / 10), base, 0, 0, 0, ...g[0].slice(5, 10), ...around.flatMap((p) => [p.x * 2, p.y * 2])] as unknown as Part;
  });
}

/** The simple version of a building: the same height, colors and main shapes, with fewer corners and its small pieces joined. */
export function simpler(parts: Part[], most = SIMPLE): Part[] {
  const tallest = parts.reduce((a, b) => (b[0] > a[0] ? b : a)), rest = parts.filter((p) => p !== tallest);
  let out = parts;
  for (let by = 0.5; by <= 40 && count(out) > most; by *= 1.4) {
    // A mansard roof names its sides by number, so its corners stay.
    out = [tallest, ...join(rest, by * 4)].map((p) => (p[2] === 5 ? p : [...p.slice(0, 10), ...thin(p.slice(10) as number[], by)] as Part));
  }
  return out;
}

/** How many small pieces a square needs before they get a file of their own. */
const MANY = 800;
/** Takes the small pieces of contributed buildings out of a square, such as window panes and frames, so a street of detailed houses doesn't hold up the first view. They come right after it. The big shapes stay, and so does everything that touches the ground, because a building's footing is worked out from it. */
export function smallOnes(parts: Part[], heavy: Set<number>): { big: Part[]; small: Part[] } {
  const little = (p: Part) => {
    if (p[8] < CONTRIBUTED || heavy.has(p[8]) || p[2] || !p[1] || (p[5] !== 1 && p[5] !== 3) || p[0] - p[1] > 7) return false;
    const at = p.slice(10) as number[], span = (k: number) => { const v = at.filter((_, i) => i % 2 === k); return Math.max(...v) - Math.min(...v); };
    return Math.hypot(span(0), span(1)) < 5.2;
  };
  const small = parts.filter(little);
  // A building made only of small pieces stays whole.
  const kept = new Set(parts.filter((p) => !little(p)).map((p) => p[8])), out = new Set(small.filter((p) => kept.has(p[8])));
  return out.size < MANY ? { big: parts, small: [] } : { big: parts.filter((p) => !out.has(p)), small: [...out] };
}

/** Splits the contributed buildings that are too heavy to show whole from far away. */
export function lighten(parts: Part[]): { parts: Part[]; details: Map<number, { id: string; parts: Part[]; triangles: number }> } {
  const groups = new Map<number, Part[]>(), details = new Map<number, { id: string; parts: Part[]; triangles: number }>();
  for (const p of parts) if (p[8] >= CONTRIBUTED && p[9]) { const g = groups.get(p[8]); if (g) g.push(p); else groups.set(p[8], [p]); }
  for (const [group, own] of groups) { const triangles = count(own); if (triangles > HEAVY) details.set(group, { id: String(own[0][9]), parts: own, triangles }); }
  if (!details.size) return { parts, details };
  return { parts: [...parts.filter((p) => !details.has(p[8])), ...[...details.values()].flatMap((d) => simpler(d.parts))], details };
}
