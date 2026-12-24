// Draws one building in clean lines, like an architect's pen drawing, without a browser or a graphics card.
import * as THREE from "three";
import type { SceneData } from "./engine/build.ts";
import { applyEdits, type Section } from "./engine/data.ts";
import { pairs } from "./engine/facades.ts";
import { type Part, partGeometry } from "./engine/parts.ts";

/** SVG paths in a box of `width` by `height`. `outline` is where the building meets the sky, and `detail` is every line inside it. */
export type Drawing = { width: number; height: number; outline: string; detail: string };
type Paths = Pick<Drawing, "outline" | "detail">;
type Line = [a: THREE.Vector3, b: THREE.Vector3];

/** How far apart floor lines are, in meters. */
const FLOOR = 3.6, PLAIN = 3;

/** Edges where the surface bends, or turns away from the viewer. */
function edges(at: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, eye: THREE.Vector3): Line[] {
  const found = new Map<string, { line: Line; faces: THREE.Vector3[] }>(), key = (p: THREE.Vector3) => p.toArray().map((v) => Math.round(v * 50)).join();
  for (let i = 0; i < at.count; i += 3) {
    const p = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(at, i + k)), n = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0]));
    if (n.lengthSq() < 1e-8) continue;
    n.normalize();
    for (const [a, b] of [[p[0], p[1]], [p[1], p[2]], [p[2], p[0]]]) {
      const id = [key(a), key(b)].sort().join("|"), edge = found.get(id) ?? { line: [a, b] as Line, faces: [] };
      edge.faces.push(n);
      found.set(id, edge);
    }
  }
  // Triangles may be wound either way, so compare them as if both faced the same side.
  return [...found.values()].filter(({ faces: [n, m] }) => { const d = m ? n.dot(m) : 0; return Math.abs(d) < 0.9 || (Math.abs(d) < 0.9999 && n.dot(eye) * m.dot(eye) * d < 0); }).map((e) => e.line);
}

/** Floor lines, except on walls without windows. */
const floors = (parts: Part[]): Line[] => parts.filter((p) => p[5] !== PLAIN).flatMap((p) => {
  const base = p[1] / 2, eaves = (p[0] - p[3]) / 2, ring = pairs(p.slice(10) as number[]), count = Math.round((eaves - base) / FLOOR);
  return Array.from({ length: Math.max(0, count - 1) }, (_, i) => base + ((i + 1) * (eaves - base)) / count).flatMap((up) => ring.map((a, i): Line => { const b = ring[(i + 1) % ring.length]; return [new THREE.Vector3(a.x, up, -a.y), new THREE.Vector3(b.x, up, -b.y)]; }));
});

/** `turn` is where the viewer stands and `rise` is how far they look down, both in radians. `size` is the longer side. */
export function drawing(sections: Section[], { size = 1600, turn = 0.6, rise = 0.2 } = {}): Drawing {
  const empty = { buildings: [], parts: [] } as unknown as SceneData;
  const parts = applyEdits(empty, { buildings: { w1: { id: "w1", name: "", by: "", sections } }, businesses: [] }, sections[0].outline[0]).parts!;
  const at = partGeometry(parts, () => 0, () => 0).attributes.position;
  const eye = new THREE.Vector3(Math.sin(turn) * Math.cos(rise), Math.sin(rise), Math.cos(turn) * Math.cos(rise)), right = new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn)), up = eye.clone().cross(right);
  const see = (p: THREE.Vector3): [number, number, number] => [p.dot(right), -p.dot(up), p.dot(eye)], spots = Array.from({ length: at.count }, (_, i) => see(new THREE.Vector3().fromBufferAttribute(at, i)));
  const low = [0, 1].map((k) => spots.reduce((m, s) => Math.min(m, s[k]), Infinity)), high = [0, 1].map((k) => spots.reduce((m, s) => Math.max(m, s[k]), -Infinity));
  const scale = size / Math.max(high[0] - low[0], high[1] - low[1]), width = Math.ceil((high[0] - low[0]) * scale) + 8, height = Math.ceil((high[1] - low[1]) * scale) + 8;
  const place = ([x, y, z]: [number, number, number]): [number, number, number] => [(x - low[0]) * scale + 4, (y - low[1]) * scale + 4, z * scale];

  // How close the nearest wall is at every pixel.
  const near = new Float32Array(width * height).fill(-Infinity), s = spots.map(place);
  for (let t = 0; t < s.length; t += 3) {
    const [a, b, c] = [s[t], s[t + 1], s[t + 2]], area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-6) continue;
    for (let y = Math.floor(Math.min(a[1], b[1], c[1])); y <= Math.max(a[1], b[1], c[1]); y++) for (let x = Math.floor(Math.min(a[0], b[0], c[0])); x <= Math.max(a[0], b[0], c[0]); x++) {
      const px = x + 0.5 - a[0], py = y + 0.5 - a[1], v = (px * (c[1] - a[1]) - py * (c[0] - a[0])) / area, w = (py * (b[0] - a[0]) - px * (b[1] - a[1])) / area;
      if (v < 0 || w < 0 || v + w > 1) continue;
      const z = a[2] + v * (b[2] - a[2]) + w * (c[2] - a[2]), i = y * width + x;
      if (z > near[i]) near[i] = z;
    }
  }
  const depth = (x: number, y: number) => (x < 0 || y < 0 || x >= width || y >= height ? -Infinity : near[Math.floor(y) * width + Math.floor(x)]);

  const paths: Paths = { outline: "", detail: "" };
  for (const [p, q] of [...edges(at, eye), ...floors(parts)]) {
    const a = place(see(p)), b = place(see(q)), long = Math.hypot(b[0] - a[0], b[1] - a[1]), steps = Math.ceil(long / 2);
    if (long < 1) continue;
    const [sx, sy] = [(-(b[1] - a[1]) / long) * 2.5, ((b[0] - a[0]) / long) * 2.5], on = (t: number) => `${(a[0] + (b[0] - a[0]) * t).toFixed(1)} ${(a[1] + (b[1] - a[1]) * t).toFixed(1)}`;
    let was: keyof Paths | null = null, from = 0;
    for (let i = 0; i <= steps; i++) {
      let now: keyof Paths | null = null;
      if (i < steps) {
        const t = (i + 0.5) / steps, [x, y, z] = [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * t), sides = [depth(x + sx, y + sy), depth(x - sx, y - sy)];
        // A line shows when the wall on either side of it isn't in front of it.
        if (Math.min(...sides, depth(x, y)) <= z + size / 250) now = sides.includes(-Infinity) ? "outline" : "detail";
      }
      if (now === was) continue;
      if (was) paths[was] += `M${on(from / steps)}L${on(i / steps)}`;
      [was, from] = [now, i];
    }
  }
  return { width, height, ...paths };
}
