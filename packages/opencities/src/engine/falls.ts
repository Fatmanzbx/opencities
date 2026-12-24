import * as THREE from "three";
import type { Ground } from "./hills.ts";
import { fog } from "./shaders.ts";

/** A waterfall: its name, how tall it is in meters, how many Wikipedias know it, and its path from the edge to the foot in half meters. */
export type Fall = [name: string, tall: number, fame: number, ...path: number[]];

const vertex = /* glsl */ `
  attribute vec3 aFall; // across from -1 to 1, meters down, how tall
  varying vec3 vFall; varying float vDist;
  void main() {
    vFall = aFall;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDist = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;
const fragment = /* glsl */ `
  ${fog}
  uniform float uTime; uniform float uStorm;
  varying vec3 vFall; varying float vDist;
  float dot2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(dot2(i), dot2(i + vec2(1.0, 0.0)), f.x), mix(dot2(i + vec2(0.0, 1.0)), dot2(i + vec2(1.0, 1.0)), f.x), f.y); }
  void main() {
    float down = vFall.y / vFall.z, across = vFall.x;
    // Water speeds up as it drops, so the streaks stretch toward the foot.
    float run = vFall.y / (14.0 + 16.0 * down) - uTime * 0.9;
    float strands = soft(vec2(across * 5.0 + 9.0, run)) * 0.6 + soft(vec2(across * 13.0, run * 2.3)) * 0.4;
    float body = 1.0 - smoothstep(0.35, 1.0, abs(across) + (strands - 0.5) * 0.7);
    float a = body * (0.8 + 0.2 * strands) * smoothstep(0.0, 0.02, down) * (1.0 - 0.45 * smoothstep(0.7, 1.0, down));
    vec3 c = mix(vec3(0.88, 0.92, 0.94), vec3(1.0), strands) * mix(uGround, vec3(1.0), 0.15) * (1.0 - 0.12 * uStorm);
    gl_FragColor = vec4(haze(c, vDist), a);
  }
`;
const mistVertex = /* glsl */ `
  attribute vec2 aMist; // size in meters, and a number of its own from 0 to 1
  uniform float uTime; uniform float uScale;
  varying float vLife; varying float vDist;
  void main() {
    float t = fract(uTime * 0.07 + aMist.y);
    vLife = sin(t * 3.1416);
    vec3 p = position + vec3(sin(aMist.y * 40.0) * 0.8, 0.9, cos(aMist.y * 40.0) * 0.8) * t * aMist.x * 0.7;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vDist = -mv.z;
    gl_PointSize = clamp(aMist.x * uScale / -mv.z, 1.0, 400.0);
    gl_Position = projectionMatrix * mv;
  }
`;
const mistFragment = /* glsl */ `
  ${fog}
  varying float vLife; varying float vDist;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    // Up close a puff would cover the whole screen.
    gl_FragColor = vec4(haze(vec3(0.93, 0.95, 0.96) * uGround, vDist), pow(max(0.0, 1.0 - d), 1.6) * vLife * 0.22 * smoothstep(15.0, 80.0, vDist));
  }
`;

/** How wide a fall is drawn. The map doesn't say, so this is typical for its height. */
export const widthOf = (tall: number) => Math.min(24, Math.max(7, 5 + tall * 0.045));

/** White water that hangs just in front of the rock, with mist at its foot. */
export function buildFalls(falls: Fall[], ground: Ground, uniforms: Record<string, THREE.IUniform>, time: THREE.IUniform<number>, scale: THREE.IUniform<number>) {
  const position: number[] = [], fall: number[] = [], index: number[] = [], mist: number[] = [], own: number[] = [];
  for (const [, tall, , ...flat] of falls) {
    const line: THREE.Vector3[] = [], out: THREE.Vector3[] = [];
    for (let i = 0; i + 3 < flat.length; i += 2) {
      const [ax, ay, bx, by] = flat.slice(i, i + 4).map((v) => v / 2), n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 3));
      for (let k = i ? 1 : 0; k <= n; k++) { const x = ax + ((bx - ax) * k) / n, z = -(ay + ((by - ay) * k) / n); line.push(new THREE.Vector3(x, ground(x, z), z)); }
    }
    // Which way the rock faces, and level across the flow.
    for (const p of line) out.push(new THREE.Vector3(ground(p.x - 12, p.z) - ground(p.x + 12, p.z), 24, ground(p.x, p.z - 12) - ground(p.x, p.z + 12)).normalize());
    // Water keeps falling, so a ledge never sends it back up.
    for (let i = 1; i < line.length; i++) line[i].y = Math.max(line[i].y, Math.min(line[i].y + 4, line[i - 1].y - 0.5));
    const from = position.length / 3, top = line[0].y, whole = Math.max(1, top - line.at(-1)!.y), wide = widthOf(tall);
    line.forEach((p, i) => {
      const flow = out[Math.max(0, i - 2)].clone().add(out[i]).add(out[Math.min(line.length - 1, i + 2)]), side = new THREE.Vector3(flow.z, 0, -flow.x);
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
      side.normalize().multiplyScalar((wide / 2) * (0.8 + 1.1 * ((top - p.y) / whole)));
      const front = p.clone().addScaledVector(out[i], 3);
      for (const s of [-1, 1]) { const q = front.clone().addScaledVector(side, s); position.push(q.x, q.y, q.z); fall.push(s, top - p.y, whole); }
      if (i) { const k = from + i * 2; index.push(k - 2, k - 1, k, k, k - 1, k + 1); }
    });
    const foot = line.at(-1)!;
    for (let i = 0; i < 9; i++) { mist.push(foot.x + Math.sin(i * 2.4) * wide * 0.6, foot.y + 4 + (i % 3) * 4, foot.z + Math.cos(i * 2.4) * wide * 0.6); own.push(Math.min(80, 18 + tall * 0.13) * (0.7 + 0.08 * i), i / 9); }
  }
  const group = new THREE.Group(), g = new THREE.BufferGeometry(), m = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("aFall", new THREE.Float32BufferAttribute(fall, 3));
  g.setIndex(index);
  m.setAttribute("position", new THREE.Float32BufferAttribute(mist, 3));
  m.setAttribute("aMist", new THREE.Float32BufferAttribute(own, 2));
  const water = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: { ...uniforms, uTime: time }, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  const puffs = new THREE.Points(m, new THREE.ShaderMaterial({ vertexShader: mistVertex, fragmentShader: mistFragment, uniforms: { ...uniforms, uTime: time, uScale: scale }, transparent: true, depthWrite: false }));
  water.renderOrder = 12;
  puffs.renderOrder = 13;
  water.frustumCulled = puffs.frustumCulled = false;
  group.add(water, puffs);
  return group;
}
