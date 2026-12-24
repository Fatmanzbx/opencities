import * as THREE from "three";
import { pairs } from "../facades.ts";
import type { Ground } from "../hills.ts";
import { streetFragment, streetVertex } from "../shaders.ts";

type Road = [width: number, ...line: number[]];
export type Skin = { defines: Record<string, number>; uniforms: Record<string, THREE.IUniform> };
export type LampSpot = readonly [x: number, y: number, z: number, wide: number];
/** How far streets are drawn in detail, how far someone walks before they are drawn again, and how long each piece is. */
const REACH = 280, AGAIN = 70, STEP = 3;

/** Real streets around a person: asphalt, sidewalks, lines and crossings, and posts under the lamps. The map alone has only a picture of the ground. The widths come from the map, and the markings are typical. */
export function streetsOf(scene: THREE.Scene, roads: Road[], green: number[][], ground: Ground, skin: Skin, lamps: LampSpot[]) {
  // Where three or more arms meet is a crossing. A street that only changes its name isn't.
  const arms = new Map<string, { n: number; half: number }>(), key = (x: number, y: number) => `${x},${y}`;
  for (const [w, ...l] of roads) for (let i = 0; i < l.length; i += 2) {
    const k = key(l[i], l[i + 1]), a = arms.get(k) ?? { n: 0, half: 0 };
    a.n += i === 0 || i === l.length - 2 ? 1 : 2; a.half = Math.max(a.half, w / 2);
    arms.set(k, a);
  }
  const parks = green.map((g) => { const ring = pairs(g); return { ring, box: new THREE.Box2().setFromPoints(ring) }; });
  const inPark = (p: THREE.Vector2) => parks.some(({ ring, box }) => { if (!box.containsPoint(p)) return false; let is = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) is = !is; } return is; });
  const mesh = (order: number, walk: number) => {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ defines: skin.defines, vertexShader: streetVertex, fragmentShader: streetFragment, uniforms: { ...skin.uniforms, uWalk: { value: walk } }, side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }));
    m.renderOrder = order; m.frustumCulled = false;
    scene.add(m);
    return m;
  };
  const sides = mesh(5.1, 1), asphalt = mesh(5.2, 0);
  const pole = new THREE.CylinderGeometry(0.06, 0.1, 8, 6).translate(0, -4, 0), steel = new THREE.MeshBasicMaterial({ color: "#2b2f33" }), posts = new THREE.InstancedMesh(pole, steel, 500);
  posts.frustumCulled = false; posts.renderOrder = 10; posts.count = 0;
  scene.add(posts);
  let cx = Infinity, cz = Infinity;

  const build = () => {
    const sets = [sides, asphalt].map(() => ({ position: [] as number[], road: [] as number[], index: [] as number[] }));
    for (const [w, ...flat] of roads) {
      const line = pairs(flat);
      if (!line.some((p, i) => Math.hypot(p.x - cx, -p.y - cz) < REACH || (i > 0 && new THREE.Line3(new THREE.Vector3(line[i - 1].x, 0, -line[i - 1].y), new THREE.Vector3(p.x, 0, -p.y)).closestPointToPoint(new THREE.Vector3(cx, 0, cz), true, new THREE.Vector3()).distanceTo(new THREE.Vector3(cx, 0, cz)) < REACH))) continue;
      const meets: [number, number][] = [], points: { p: THREE.Vector2; side: THREE.Vector2; s: number }[] = [];
      let s = 0;
      line.forEach((p, i) => {
        const a = arms.get(key(flat[i * 2], flat[i * 2 + 1]))!;
        if (a.n > 2 && a.half >= 3) meets.push([s, a.half]);
        const next = line[i + 1], prev = line[i - 1], d = (next ?? p).clone().sub(prev ?? p), one = next ? next.clone().sub(p) : p.clone().sub(prev);
        // Corners are widened, so a bend keeps its width.
        const turn = Math.max(0.5, Math.abs(d.clone().normalize().dot(one.clone().normalize()))), side = new THREE.Vector2(-d.y, d.x).normalize().divideScalar(turn);
        points.push({ p, side, s });
        if (!next) return;
        const long = one.length(), n = Math.floor(long / STEP), square = new THREE.Vector2(-one.y, one.x).normalize();
        for (let k = 1; k <= n; k++) { const t = (k * STEP) / long; if (t < 0.98) points.push({ p: p.clone().lerp(next, t), side: square, s: s + k * STEP }); }
        s += long;
      });
      const strip = (into: (typeof sets)[number], half: number) => {
        const across = Math.max(2, Math.ceil(half / 3)) * 2;
        let before = -1;
        for (const { p, side, s: at } of points) {
          if (Math.hypot(p.x - cx, -p.y - cz) > REACH + 20) { before = -1; continue; }
          const free = meets.reduce((m, [j, h]) => Math.min(m, Math.abs(at - j) - h), 99), start = into.position.length / 3;
          for (let k = 0; k <= across; k++) { const u = (k / across) * 2 - 1, x = p.x + side.x * half * u, z = -(p.y + side.y * half * u); into.position.push(x, ground(x, z) + 0.03, z); into.road.push(u * half, free, w / 2, at); }
          if (before >= 0) for (let k = 0; k < across; k++) into.index.push(before + k, before + k + 1, start + k, start + k, before + k + 1, start + k + 1);
          before = start;
        }
      };
      strip(sets[1], w / 2);
      if (!inPark(line[line.length >> 1])) strip(sets[0], w / 2 + (w >= 9 ? 7 : 4));
    }
    [sides, asphalt].forEach((m, i) => {
      m.geometry.dispose();
      m.geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(sets[i].position, 3)).setAttribute("aRoad", new THREE.Float32BufferAttribute(sets[i].road, 4)).setIndex(sets[i].index);
    });
    const spot = new THREE.Matrix4();
    posts.count = 0;
    for (const [x, y, z] of lamps) if (posts.count < 500 && Math.hypot(x - cx, z - cz) < REACH) posts.setMatrixAt(posts.count++, spot.makeTranslation(x, y, z));
    posts.instanceMatrix.needsUpdate = true;
  };
  return {
    follow(x: number, z: number) { if (Math.hypot(x - cx, z - cz) < AGAIN) return; cx = x; cz = z; build(); },
    dispose() { for (const m of [sides, asphalt]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } posts.removeFromParent(); posts.dispose(); pole.dispose(); steel.dispose(); },
  };
}
