import * as THREE from "three";
import type { SceneData } from "./build.ts";
import { pairs } from "./facades.ts";
import type { Landmark } from "./data.ts";
import { footing, type Ground } from "./hills.ts";

/** An upright solid standing in for a building, for finding what someone tapped. */
export type Solid = { id: string; ring: THREE.Vector2[]; low: number; high: number; box: THREE.Box3; /** The outline is only roughly right, so there may be gaps inside it. */ rough?: boolean; /** People can be inside it, such as on a bridge's road, and look out. */ open?: boolean };

const hull = (points: THREE.Vector2[]) => {
  const p = [...points].sort((a, b) => a.x - b.x || a.y - b.y), turn = (o: THREE.Vector2, a: THREE.Vector2, b: THREE.Vector2) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list: THREE.Vector2[]) => list.reduce<THREE.Vector2[]>((h, q) => { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); return h; }, []);
  return [...half(p).slice(0, -1), ...half([...p].reverse()).slice(0, -1)];
};

/** Only buildings with a map id can be tapped. `all` adds the others, which still stop people who walk. */
export function solidsOf(data: SceneData, ground: Ground, all = false): Solid[] {
  const out: Solid[] = [];
  const add = (id: string | 0, ring: THREE.Vector2[], low: number, high: number, rough?: boolean) => {
    if ((!id && !all) || ring.length < 3) return;
    const box = new THREE.Box3();
    for (const p of ring) box.expandByPoint(new THREE.Vector3(p.x, low, -p.y));
    box.max.y = high;
    out.push({ id: id || "", ring, low, high, box, rough });
  };
  for (const [id, height, ...flat] of data.buildings) { const ring = pairs(flat), { foot, rise } = footing(ground, ring); add(id, ring, foot, foot + rise + height / 2); }
  for (const p of data.parts ?? []) { const ring = pairs(p.slice(10) as number[]), { foot, rise } = footing(ground, ring); add(p[9], ring, foot + (p[1] ? p[1] / 2 + rise : 0), foot + rise + p[0] / 2); }
  for (const m of data.models ?? []) {
    // People walk along the road of a bridge, through its towers.
    if (all ? m.open : !m.id) continue;
    const sum = [0, 0, 0], points: THREE.Vector2[] = [];
    let high = 0, low = m.foot / 10;
    for (let i = 0; i < m.corners.length; i += 3) { for (const j of [0, 1, 2]) sum[j] += m.corners[i + j]; points.push(new THREE.Vector2(sum[0] / 10, sum[2] / 10)); high = Math.max(high, sum[1] / 10); low = Math.min(low, sum[1] / 10); }
    add(m.id ?? 0, hull(points), low, high, true);
  }
  return out;
}

/** The blocks of landmarks that aren't buildings, such as bridges. `flat` turns a latitude and longitude into half meters from the center. */
export const blocksOf = (landmarks: Pick<Landmark, "id" | "shape">[] = [], flat: (at: [number, number]) => number[]): Solid[] => landmarks.flatMap(({ id, shape = [] }) => shape.map(({ ends, width, low, high }) => {
  const [a, b] = ends.map((e) => { const [x, y] = flat(e); return new THREE.Vector2(x / 2, y / 2); }), side = b.clone().sub(a).normalize().rotateAround(new THREE.Vector2(), Math.PI / 2).multiplyScalar(width / 2);
  const ring = [a.clone().sub(side), b.clone().sub(side), b.clone().add(side), a.clone().add(side)], box = new THREE.Box3();
  for (const p of ring) for (const y of [low, high]) box.expandByPoint(new THREE.Vector3(p.x, y, -p.y));
  return { id, ring, low, high, box, open: true };
}));
/** Whether a spot on the ground, as x and y, is inside an outline. */
export const holds = (ring: THREE.Vector2[], x: number, y: number) => ring.reduce((inside, a, i) => { const b = ring[(i + 1) % ring.length]; return a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x ? !inside : inside; }, false);

/** How far a spot on the ground is from an outline, in meters, and 0 inside it. */
export const apart = (ring: { x: number; y: number }[], x: number, y: number) => holds(ring as THREE.Vector2[], x, y) ? 0 : Math.min(...ring.map((a, i) => { const b = ring[(i + 1) % ring.length], dx = b.x - a.x, dy = b.y - a.y, k = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a.x + dx * k - x, a.y + dy * k - y); }));

/** The first building a ray meets. With the ground, a building behind a hill doesn't count. */
export function pick(ray: THREE.Ray, solids: Solid[], ground?: Ground): Solid | null {
  let best: Solid | null = null, near = Infinity;
  const hit = new THREE.Vector3(), { origin: o, direction: d } = ray;
  for (const s of solids) {
    if (!ray.intersectBox(s.box, hit)) continue;
    if (s.open && o.y > s.low && o.y < s.high && holds(s.ring, o.x, -o.z)) continue;
    let t = Infinity;
    s.ring.forEach((a, i) => {
      const b = s.ring[(i + 1) % s.ring.length], ex = b.x - a.x, ez = -b.y + a.y, det = d.x * ez - d.z * ex;
      if (Math.abs(det) < 1e-9) return;
      const wx = a.x - o.x, wz = -a.y - o.z, k = (wx * ez - wz * ex) / det, along = (wx * d.z - wz * d.x) / det, up = o.y + d.y * k;
      if (k > 0 && along >= 0 && along <= 1 && up >= s.low && up <= s.high) t = Math.min(t, k);
    });
    if (d.y < 0) {
      const k = (s.high - o.y) / d.y, x = o.x + d.x * k, y = -(o.z + d.z * k);
      if (k > 0 && holds(s.ring, x, y)) t = Math.min(t, k);
    }
    if (t < near) [near, best] = [t, s];
  }
  // Steps grow with the distance. The last part is the building's own foot, which may be in a slope.
  if (best && ground) for (let k = 2; k < near - 6; k += Math.max(2, k * 0.03)) if (ground(o.x + d.x * k, o.z + d.z * k) > o.y + d.y * k + 0.5) return null;
  return best;
}

/** A see-through shell around the chosen building. */
export function shell(solids: Solid[]) {
  const position: number[] = [];
  for (const { ring, low, high } of solids) {
    const c = ring.reduce((m, p) => m.add(p), new THREE.Vector2()).divideScalar(ring.length), out = ring.map((p) => p.clone().add(p.clone().sub(c).setLength(0.7))), top = high + 0.7;
    out.forEach((a, i) => { const b = out[(i + 1) % out.length]; position.push(a.x, low, -a.y, b.x, low, -b.y, b.x, top, -b.y, a.x, low, -a.y, b.x, top, -b.y, a.x, top, -a.y); });
    for (const t of THREE.ShapeUtils.triangulateShape(out, [])) for (const i of t) position.push(out[i].x, top, -out[i].y);
  }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
}
