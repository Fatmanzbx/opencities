import * as THREE from "three";
import type { World } from "./collide.ts";
import { GREEN, ROUND, YELLOW } from "../traffic.ts";
import type { Piece, Roads } from "./roads.ts";
import type { Post } from "./things.ts";

export type LampSpot = readonly [x: number, y: number, z: number, wide: number];
const REACH = 280, AGAIN = 70, MOST = 700;

/** Joins colored pieces into one shape, so all posts of a kind are drawn at once. */
function join(list: [g: THREE.BufferGeometry, color: string, lens?: number][]) {
  const position: number[] = [], normal: number[] = [], color: number[] = [], lens: number[] = [];
  for (const [g, c, l = -1] of list) {
    const f = g.toNonIndexed(), rgb = new THREE.Color().setStyle(c, THREE.LinearSRGBColorSpace).toArray();
    position.push(...f.attributes.position.array); normal.push(...f.attributes.normal.array);
    for (let i = 0; i < f.attributes.position.count; i++) { color.push(...rgb); lens.push(l); }
    g.dispose(); f.dispose();
  }
  const g = new THREE.BufferGeometry();
  for (const [name, a, n] of [["position", position, 3], ["normal", normal, 3], ["aColor", color, 3], ["aLens", lens, 1]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
  return g;
}

const vertex = /* glsl */ `
  attribute vec3 aColor; attribute float aLens; attribute float aFirst;
  varying vec3 vColor; varying vec3 vOut; varying float vLens; varying float vFirst; varying float vDist;
  void main() {
    vColor = aColor; vLens = aLens; vFirst = aFirst; vOut = mat3(instanceMatrix) * normal;
    vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    vDist = -mv.z; gl_Position = projectionMatrix * mv;
  }`;
const fragment = /* glsl */ `
  uniform vec3 uSun, uBeam, uShade, uHorizon; uniform float uNight, uStorm, uFar, uRound;
  varying vec3 vColor; varying vec3 vOut; varying float vLens; varying float vFirst; varying float vDist;
  void main() {
    vec3 c = vColor * (uShade * 0.8 + uBeam * 0.4 * max(dot(normalize(vOut), uSun), 0.0) * (1.0 - uStorm * 0.75));
    if (vLens > 2.5) c = mix(c, vec3(1.0, 0.90, 0.68), uNight);
    else if (vLens > -0.5) {
      // Red is 0, yellow is 1 and green is 2. One street waits while the other goes.
      float t = mod(uRound + (vFirst > 0.5 ? 0.0 : ${(ROUND / 2).toFixed(1)}), ${ROUND.toFixed(1)}), now = t < ${GREEN.toFixed(1)} ? 2.0 : t < ${YELLOW.toFixed(1)} ? 1.0 : 0.0;
      c = abs(vLens - now) < 0.5 ? (vLens < 0.5 ? vec3(1.0, 0.20, 0.14) : vLens < 1.5 ? vec3(1.0, 0.76, 0.18) : vec3(0.24, 0.98, 0.56)) : vColor * 0.35;
    }
    gl_FragColor = vec4(mix(c, uHorizon, smoothstep(uFar * 0.32, uFar * 1.25, vDist)), 1.0);
  }`;

/** Where traffic lights stand: before each crossing of two main streets, on the side people drive on. `turn` faces the drivers. */
export function signalsNear(roads: Roads, x: number, z: number, far: number, left = false) {
  const pieces = [...roads.near(x, z, far)], met = roads.crossings(pieces), out: { x: number; z: number; turn: number; first: boolean }[] = [];
  for (const p of pieces) for (const c of met.get(p.road) ?? []) for (const way of [-1, 1]) {
    const s = c.at - p.from + way * (c.half + 3);
    if (s < 0 || s > p.long) continue;
    const side = (left ? way : -way) * (p.width / 2 + 0.9), at = s - way * 0.6, px = p.ax + p.dx * at - p.dz * side, pz = p.az + p.dz * at + p.dx * side;
    // Never in another street, and never two in one spot.
    if (Math.hypot(px - x, pz - z) > far || roads.edge(px, pz) < 0.4 || out.some((o) => Math.hypot(o.x - px, o.z - pz) < 2.5)) continue;
    out.push({ x: px, z: pz, turn: Math.atan2(p.dx * way, p.dz * way), first: c.first });
  }
  return out;
}
/** The street a lamp belongs to: the one whose edge it stands on. */
export function streetOf(roads: Roads, [x, , z, wide]: LampSpot) {
  let best: Piece | null = null, near = 0.6;
  for (const p of roads.near(x, z, wide / 2 + 1)) { const off = Math.abs(roads.away(p, x, z) - wide / 2); if (p.width === wide && off < near) { near = off; best = p; } }
  return best;
}

/** Street lamps with an arm over the road, and traffic lights that change. The shapes are by zhou-boxuan. Lights that would hang over a crossing go out through `dim`. */
export function postsOf(scene: THREE.Scene, roads: Roads, world: World, uniforms: Record<string, THREE.IUniform>, spots: LampSpot[], dim: (which: Set<number>) => void, left: boolean, stand: (list: Post[]) => void, country = false) {
  const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), pole = (h: number, r: number) => new THREE.CylinderGeometry(r * 0.7, r, h + 0.5, 7).translate(0, h / 2 - 0.25, 0);
  const lens = (y: number, c: string, n: number): [THREE.BufferGeometry, string, number] => [new THREE.CylinderGeometry(0.11, 0.11, 0.05, 12).rotateX(Math.PI / 2).translate(0, y, 0.19), c, n];
  const lamp = join([[pole(8.1, 0.09), "#3d4346"], [new THREE.CylinderGeometry(0.17, 0.2, 1.2, 8).translate(0, 0.1, 0), "#33383b"], [box(0.08, 0.08, 1.5, 0, 8.08, 0.7), "#3d4346"], [box(0.28, 0.12, 0.7, 0, 8.06, 1.5), "#4b5256"], [box(0.2, 0.03, 0.55, 0, 7.98, 1.5), "#d9d4c4", 3]]);
  const signal = join([[pole(4.4, 0.08), "#3a3f42"], [box(0.36, 1.08, 0.28, 0, 3.8, 0.02), "#24282a"], lens(4.14, "#8a2d26", 0), lens(3.8, "#8a6c24", 1), lens(3.46, "#1f7a4c", 2)]);
  const round = { value: 0 }, material = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: { ...uniforms, uRound: round } });
  const kinds = [lamp, signal].map((g) => {
    const first = new THREE.InstancedBufferAttribute(new Float32Array(MOST), 1), m = new THREE.InstancedMesh(g.setAttribute("aFirst", first), material, MOST);
    m.frustumCulled = false; m.renderOrder = 10; m.count = 0;
    scene.add(m);
    return { m, first };
  });
  const seat = new THREE.Object3D(), indoors = (x: number, z: number) => world.floor(x, world.ground(x, z) + 0.5, z) > world.ground(x, z) + 0.45 || world.push({ x, y: world.ground(x, z), z }, 0.1, 2);
  let cx = Infinity, cz = Infinity;
  const put = ({ m, first }: (typeof kinds)[number], x: number, z: number, turn: number, one: boolean) => {
    if (m.count >= MOST) return;
    seat.position.set(x, world.ground(x, z), z); seat.rotation.y = turn; seat.updateMatrix();
    first.setX(m.count, Number(one)); m.setMatrixAt(m.count++, seat.matrix);
  };
  return {
    round,
    follow(x: number, z: number, dt: number) {
      round.value = (round.value + dt) % ROUND;
      if (Math.hypot(x - cx, z - cz) < AGAIN) return;
      cx = x; cz = z;
      const out = new Set<number>(), solid: Post[] = [];
      for (const k of kinds) k.m.count = 0;
      spots.forEach((s, i) => {
        if (Math.hypot(s[0] - x, s[2] - z) > REACH) return;
        const p = streetOf(roads, s);
        // From the lamp toward the middle of its street.
        const t = p ? (s[0] - p.ax) * p.dx + (s[2] - p.az) * p.dz : 0, ix = p ? p.ax + p.dx * t - s[0] : 0, iz = p ? p.az + p.dz * t - s[2] : 0, d = Math.hypot(ix, iz) || 1, px = s[0] - (ix / d) * 1.5, pz = s[2] - (iz / d) * 1.5;
        if (!p || roads.edge(px, pz, p.road) < 0.3 || indoors(px, pz)) out.add(i);
        else { put(kinds[0], px, pz, Math.atan2(ix, iz), false); solid.push({ x: px, z: pz, r: 0.18, tall: 8 }); }
      });
      for (const s of country ? [] : signalsNear(roads, x, z, REACH, left)) if (!indoors(s.x, s.z)) { put(kinds[1], s.x, s.z, s.turn, s.first); solid.push({ x: s.x, z: s.z, r: 0.1, tall: 4.4 }); }
      for (const { m, first } of kinds) { m.instanceMatrix.needsUpdate = true; first.needsUpdate = true; }
      dim(out);
      stand(solid);
    },
    dispose() { for (const { m } of kinds) { m.removeFromParent(); m.dispose(); m.geometry.dispose(); } material.dispose(); dim(new Set()); },
  };
}
