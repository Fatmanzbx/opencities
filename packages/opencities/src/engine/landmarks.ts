import * as THREE from "three";
import { BAY } from "./facades.ts";
import type { Ground } from "./hills.ts";
import { FACADE } from "./shaders.ts";

/** A tower that narrows smoothly, which stacked blocks can't show. Each level is a height above the street, then its outline, all in half meters. Every outline has the same number of points. */
export type Taper = { color: string; levels: [up: number, ...ring: number[]][] };
/** A beam of an open tower: color, half its thickness in meters, then both ends as east, north and up from the sea, in half meters. */
export type Beam3 = [color: string, half: number, x1: number, y1: number, z1: number, x2: number, y2: number, z2: number];

/** Landmarks whose true shapes were measured in a laser scan, because the map draws them wrong. */
export function landmarkGeometry(tapers: Taper[], beams: Beam3[], ground: Ground) {
  const position: number[] = [], normal: number[] = [], wall: number[] = [], build: number[] = [], paint: number[] = [];
  const put = (p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, about: number[], color: number[]) => {
    position.push(p.x, p.y, p.z);
    normal.push(n.x, n.y, n.z);
    wall.push(u, v);
    build.push(...about);
    paint.push(...color);
  };
  tapers.forEach(({ color, levels }, index) => {
    const rgb = new THREE.Color(color).toArray(), top = levels.at(-1)![0] / 2, about = [11 + index, 0, FACADE.glass, top];
    const foot = ground(levels[0][1] / 2, -levels[0][2] / 2), count = (levels[0].length - 1) / 2;
    const at = (level: number, i: number) => { const l = levels[level], k = (i % count) * 2; return new THREE.Vector3(l[k + 1] / 2, l[0] / 2 + foot, -l[k + 2] / 2); };
    const middle = levels[0].slice(1).reduce((m, v, i) => (i % 2 ? m.setZ(m.z - v / 2 / count) : m.setX(m.x + v / 2 / count)), new THREE.Vector3());
    // Windows are counted along the lowest outline, so their lines run unbroken to the top.
    const along = [0];
    for (let i = 0; i < count; i++) along.push(along[i] + at(0, i).distanceTo(at(0, i + 1)) / BAY[FACADE.glass]);
    const out = (level: number, i: number) => {
      const side = at(level, i + 1).sub(at(level, i + count - 1)), n = new THREE.Vector3(-side.z, 0, side.x).normalize();
      return n.dot(at(level, i).sub(middle).setY(0)) < 0 ? n.negate() : n;
    };
    for (let l = 0; l + 1 < levels.length; l++) for (let i = 0; i < count; i++) {
      for (const [a, b] of [[l, i], [l, i + 1], [l + 1, i + 1], [l, i], [l + 1, i + 1], [l + 1, i]]) put(at(a, b), out(a, b), along[b], levels[a][0] / 2, about, rgb);
    }
    const last = levels.length - 1, ring = Array.from({ length: count }, (_, i) => at(last, i)), up = new THREE.Vector3(0, 1, 0);
    for (const tri of THREE.ShapeUtils.triangulateShape(ring.map((p) => new THREE.Vector2(p.x, p.z)), [])) for (const i of tri) put(ring[i], up, 0, -1, about, rgb);
  });
  for (const [color, half, x1, y1, z1, x2, y2, z2] of beams) {
    const a = new THREE.Vector3(x1 / 2, z1 / 2, -y1 / 2), b = new THREE.Vector3(x2 / 2, z2 / 2, -y2 / 2), d = b.clone().sub(a).normalize();
    const side = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize(), rise = new THREE.Vector3().crossVectors(side, d);
    const corner = (end: THREE.Vector3, k: number) => end.clone().addScaledVector(side, k === 0 || k === 3 ? -half : half).addScaledVector(rise, k < 2 ? -half : half);
    const rgb = new THREE.Color(color).toArray(), about = [5, 0, FACADE.plain, 20];
    for (let k = 0; k < 4; k++) {
      const m = (k + 1) % 4, n = corner(a, k).add(corner(a, m)).multiplyScalar(0.5).sub(a).normalize();
      for (const p of [corner(a, k), corner(b, k), corner(b, m), corner(a, k), corner(b, m), corner(a, m)]) put(p, n, 0, 20, about, rgb);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, size] of [["position", position, 3], ["normal", normal, 3], ["aWall", wall, 2], ["aBuild", build, 4], ["aPaint", paint, 3]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  return g;
}
