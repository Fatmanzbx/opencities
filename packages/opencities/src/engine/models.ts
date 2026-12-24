import * as THREE from "three";
import { BAY } from "./facades.ts";
import { FACADE } from "./shaders.ts";

/** A building's true shape: walls and roof as triangles. Corners are east, up and north in decimeters, each written as the change from the one before it. */
export type Model = { /** People can walk through it, as on a bridge. */ open?: boolean; /** A detailed version waits in the `near` folder: how far east and north of the center its own spot is, in decimeters. */ near?: [east: number, north: number]; name?: string; id?: string; /** The street, in decimeters. */ foot: number; corners: number[]; faces: [color: string, kind: keyof typeof KINDS, ...corner: number[]][] };
/** Plain walls have no windows, and lit ones glow after dark. */
const KINDS = { plain: FACADE.plain, windows: FACADE.punched, glass: FACADE.glass, stone: FACADE.piers, bands: FACADE.ribbon, lit: FACADE.lit } as const;
/** Faces that meet more gently than this share their light, so domes look round. */
const GENTLE = Math.cos((38 * Math.PI) / 180);

export function modelGeometry(models: Model[], known: (id: string | 0) => number) {
  let count = 0;
  for (const m of models) for (const f of m.faces) count += f.length - 2;
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3), wall = new Float32Array(count * 2), build = new Float32Array(count * 4), paint = new Float32Array(count * 3);
  const from: number[] = [];
  let k = 0;
  models.forEach(({ id, foot, corners, faces }, index) => {
    from.push(k);
    const at: THREE.Vector3[] = [], sum = [0, 0, 0];
    for (let i = 0; i < corners.length; i += 3) {
      for (const j of [0, 1, 2]) sum[j] += corners[i + j];
      at.push(new THREE.Vector3(sum[0] / 10, sum[1] / 10, -sum[2] / 10));
    }
    const street = foot / 10, tall = at.reduce((h, p) => Math.max(h, p.y), 0) - street, around: THREE.Vector3[][] = at.map(() => []);
    const flat = faces.map(([, , ...c]) => {
      const out: THREE.Vector3[] = [];
      for (let i = 0; i < c.length; i += 3) {
        const n = at[c[i + 1]].clone().sub(at[c[i]]).cross(at[c[i + 2]].clone().sub(at[c[i]]));
        for (const j of [0, 1, 2]) around[c[i + j]].push(n);
        out.push(n);
      }
      return out;
    });
    faces.forEach(([color, kind, ...c], g) => {
      const tint = color ? new THREE.Color(color).toArray() : [-1, -1, -1], facade = KINDS[kind];
      c.forEach((v, i) => {
        const own = flat[g][Math.floor(i / 3)], n = own.clone().normalize(), p = at[v], up = n.y;
        const soft = around[v].reduce((s, o) => (o.dot(n) > GENTLE * o.length() ? s.add(o) : s), new THREE.Vector3()).normalize();
        position.set([p.x, p.y, p.z], k * 3);
        normal.set([soft.x, soft.y, soft.z], k * 3);
        // Windows are counted along the wall. Anything that faces the sky is a roof.
        wall.set(up > 0.25 ? [0, -1] : [(p.x * n.z - p.z * n.x) / Math.max(0.2, Math.hypot(n.x, n.z)) / (BAY[facade] ?? 3), Math.max(0, p.y - street)], k * 2);
        build.set([11 + (index % 89), known(id ?? 0), facade, tall], k * 4);
        // A flat roof over windows shows the aerial photo.
        paint.set(up > 0.95 && facade < FACADE.plain ? [-1, -1, -1] : tint, k * 3);
        k++;
      });
    });
  });
  const g = new THREE.BufferGeometry();
  for (const [name, list, size] of [["position", position, 3], ["normal", normal, 3], ["aWall", wall, 2], ["aBuild", build, 4], ["aPaint", paint, 3]] as const) g.setAttribute(name, new THREE.BufferAttribute(list, size));
  /** Where each model starts, so one can be left out while its detailed version shows. */
  g.userData.from = [...from, k];
  return g;
}

/** Draws every model except the hidden ones. */
export function hideModels(g: THREE.BufferGeometry, hidden: Set<number>) {
  const from = g.userData.from as number[];
  g.clearGroups();
  for (let i = 0; i + 1 < from.length; i++) {
    if (hidden.has(i)) continue;
    let j = i;
    while (j + 2 < from.length && !hidden.has(j + 1)) j++;
    g.addGroup(from[i], from[j + 1] - from[i], 0);
    i = j;
  }
}
