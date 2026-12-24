import * as THREE from "three";
import type { buildLight } from "../light.ts";
import { jetsOf } from "./jets.ts";

const WHEEL = 0.345;
type Light = ReturnType<typeof buildLight>["uniforms"];
export type Car = Awaited<ReturnType<typeof loadCar>>;

type Part = { name: string; vertices: number; indices: number; /** The size that positions are fractions of, and whether corners are counted in 32 bits. */ scale: number; wide: boolean; position: number; normal: number; color: number; index: number; bones?: number; weights?: number };
/** Reads a file written by site/scripts/art. */
async function loadParts(url: string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} could not be loaded (${r.status})`);
  const all = await r.arrayBuffer(), long = new DataView(all).getUint32(0, true), head: Part[] = JSON.parse(new TextDecoder().decode(new Uint8Array(all, 4, long))), base = 4 + long;
  return new Map(head.map((p) => {
    const g = new THREE.BufferGeometry(), n = p.vertices;
    g.setAttribute("position", new THREE.BufferAttribute(Float32Array.from(new Int16Array(all, base + p.position, n * 3), (v) => (v * p.scale) / 32767), 3));
    g.setAttribute("normal", new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int8Array(all, base + p.normal, n * 4), 4), 3, 0, true));
    g.setAttribute("color", new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Uint8Array(all, base + p.color, n * 4), 4), 3, 0, true));
    g.setIndex(new THREE.BufferAttribute(p.wide ? new Uint32Array(all, base + p.index, p.indices) : new Uint16Array(all, base + p.index, p.indices), 1));
    if (p.bones !== undefined) {
      g.setAttribute("skinIndex", new THREE.BufferAttribute(new Uint8Array(all, base + p.bones, n * 4), 4));
      g.setAttribute("skinWeight", new THREE.BufferAttribute(new Uint8Array(all, base + p.weights!, n * 4), 4, true));
    }
    return [p.name, g] as const;
  }));
}

/** The sky, a pale street and a dark skyline, as something for paint and glass to reflect. */
function surroundings(renderer: THREE.WebGLRenderer, light: Light) {
  const scene = new THREE.Scene();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { uSky: light.uSky, uMid: light.uMid, uHaze: light.uHorizon, uSun: light.uDisc, uGlare: light.uGlare, uGround: light.uGround, uNight: light.uNight },
    vertexShader: "varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform vec3 uSky, uMid, uHaze, uSun, uGlare, uGround; uniform float uNight; varying vec3 vAt;
      float h(float n) { return fract(sin(n * 91.7) * 4373.5); }
      void main() {
        vec3 d = normalize(vAt); float a = atan(d.z, d.x) * 7.0, up = d.y;
        vec3 c = mix(mix(uHaze, uMid, smoothstep(0.0, 0.25, up)), uSky, smoothstep(0.2, 0.75, up));
        float roof = 0.1 + 0.32 * h(floor(a)) * h(floor(a) + 3.0);
        // At night the skyline is full of lit windows, and street lamps line the road.
        float lit = step(0.62, h(floor(a * 6.0) * 1.7 + floor(up * 60.0) * 3.1)) * uNight;
        c = mix(c, vec3(0.30, 0.33, 0.38) * (0.7 + 0.5 * h(floor(a) + 9.0)) * uGround + vec3(1.0, 0.72, 0.40) * lit * 0.8, smoothstep(0.02, -0.02, up - roof));
        c = mix(c, vec3(0.30, 0.30, 0.31) * uGround + vec3(0.20, 0.12, 0.05) * uNight, smoothstep(0.0, -0.05, up));
        c += vec3(1.0, 0.72, 0.42) * uNight * 2.0 * smoothstep(0.16, 0.0, length(vec2(fract(a * 0.6) - 0.5, (up - 0.5) * 3.0)));
        c += uGlare * vec3(1.0, 1.035, 1.1) * (pow(max(dot(d, uSun), 0.0), 350.0) * 22.0 + pow(max(dot(d, uSun), 0.0), 8.0) * 0.25);
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  scene.add(dome);
  const maker = new THREE.PMREMGenerator(renderer), map = maker.fromScene(scene, 0.01).texture;
  maker.dispose(); dome.geometry.dispose(); dome.material.dispose();
  return map;
}

type Parts = Map<string, THREE.BufferGeometry>;
/** The sculpted body from scripts/art/car.mjs, with wheels that turn. */
function coupe(parts: Parts, env: THREE.Texture, color: string) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const base = { envMap: env, vertexColors: true }, tail = new THREE.MeshBasicMaterial({ color: "#7d1512" });
  const metal = new THREE.MeshStandardMaterial({ envMap: env, color: "#74787d", metalness: 1, roughness: 0.3, side: THREE.DoubleSide }), rubber = new THREE.MeshStandardMaterial({ envMap: env, color: "#1c1c1e", roughness: 0.9, envMapIntensity: 0.4 }), iron = new THREE.MeshStandardMaterial({ envMap: env, color: "#6d6f73", metalness: 0.9, roughness: 0.45 }), caliper = new THREE.MeshStandardMaterial({ envMap: env, color: "#d9a21b", roughness: 0.45 });
  const materials: Record<string, THREE.Material> = {
    // Colored paint under a clear, shiny coat.
    paint: new THREE.MeshPhysicalMaterial({ ...base, color, metalness: 0.25, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 0.85 }),
    glass: new THREE.MeshPhysicalMaterial({ ...base, color: "#0d1216", roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.1 }),
    dark: new THREE.MeshStandardMaterial({ ...base, color: "#17181a", roughness: 0.6, envMapIntensity: 0.6 }),
    seams: new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(0.2) }),
    metal: new THREE.MeshStandardMaterial({ ...base, color: "#c9ccd0", metalness: 1, roughness: 0.2 }),
    plate: new THREE.MeshStandardMaterial({ ...base, roughness: 0.5 }), lamps: new THREE.MeshBasicMaterial({ color: "#fff7e2" }), tails: tail,
  };
  const add = (to: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g, m); o.renderOrder = 10; to.add(o); return o; };
  for (const [name, g] of parts) add(body, g, materials[name]);

  // Wheels are turned on a lathe, around x. The outside face is +x.
  const lathe = (points: [out: number, r: number][]) => new THREE.LatheGeometry(points.map(([x, r]) => new THREE.Vector2(r, x)), 48).rotateZ(-Math.PI / 2);
  const tire = lathe([[-0.115, 0.235], [-0.128, 0.27], [-0.122, 0.315], [-0.1, 0.341], [-0.05, WHEEL + 0.004], [-0.047, WHEEL - 0.004], [-0.04, WHEEL - 0.004], [-0.037, WHEEL + 0.005], [0.037, WHEEL + 0.005], [0.04, WHEEL - 0.004], [0.047, WHEEL - 0.004], [0.05, WHEEL + 0.004], [0.1, 0.341], [0.122, 0.315], [0.128, 0.27], [0.115, 0.235]]);
  const rim = lathe([[-0.115, 0.236], [-0.1, 0.222], [0.06, 0.212], [0.1, 0.222], [0.118, 0.238], [0.122, 0.243], [0.116, 0.246]]), disc = lathe([[0.012, 0.06], [0.012, 0.172], [-0.012, 0.172], [-0.012, 0.06]]), hub = lathe([[0.03, 0.062], [0.088, 0.05], [0.1, 0.034], [0.102, 0.001]]);
  // Five split spokes, thicker at the hub.
  const line = new THREE.Shape();
  [[-0.032, 0.03], [-0.045, 0.12], [-0.062, 0.226], [-0.036, 0.232], [-0.018, 0.13], [0, 0.092], [0.018, 0.13], [0.036, 0.232], [0.062, 0.226], [0.045, 0.12], [0.032, 0.03]].forEach(([u, v], i) => (i ? line.lineTo(u, v) : line.moveTo(u, v)));
  const spoke = new THREE.ExtrudeGeometry(line, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.005, bevelSegments: 2 }).rotateY(Math.PI / 2).translate(0.072, 0, 0);
  const pad = new THREE.BoxGeometry(0.05, 0.15, 0.07).translate(0.012, 0.02, 0.145);
  const wheels = [[-1, 1.4], [1, 1.4], [-1, -1.36], [1, -1.36]].map(([s, z]) => {
    const turn = new THREE.Group(), side = new THREE.Group(), spin = new THREE.Group();
    turn.position.set(s * 0.795, WHEEL, z); root.add(turn); turn.add(side); side.add(spin);
    // Turned half way round on the right, so the face always looks outward.
    if (s < 0) side.rotation.y = Math.PI;
    add(spin, tire, rubber); add(spin, rim, metal); add(spin, disc, iron); add(spin, hub, metal); add(side, pad, caliper);
    for (let i = 0; i < 5; i++) add(spin, spoke, metal).rotation.x = (i * Math.PI * 2) / 5;
    return { turn, spin, way: s };
  });
  return { root, wheels, tail, materials: [...Object.values(materials), metal, rubber, iron, caliper] };
}

/** Two soft beams on the road ahead of the car, seen after dark. */
function headlights(light: Record<string, THREE.IUniform>) {
  const m = new THREE.ShaderMaterial({ uniforms: { uNight: light.uNight }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -40, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: "varying vec2 vAt; void main() { vAt = vec2(position.x, position.z - 2.2); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: "uniform float uNight; varying vec2 vAt; float beam(float x) { float w = 0.35 + vAt.y * 0.17; return exp(-pow((vAt.x - x) / w, 2.0)) / (0.6 + w); } void main() { float f = smoothstep(0.0, 1.5, vAt.y) * exp(-vAt.y / 15.0) * (1.0 - smoothstep(20.0, 27.0, vAt.y)); gl_FragColor = vec4(1.0, 0.94, 0.8, uNight * 0.95 * f * (beam(-0.62) + beam(0.62))); }" });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(16, 27).rotateX(-Math.PI / 2).translate(0, 0, 15.7), m);
  o.renderOrder = 7;
  return o;
}

/** Where the air comes out, in meters from the middle of the car: one nozzle behind each wheel, and two at the back. */
const UNDER = [[-0.72, 0.95], [0.72, 0.95], [-0.72, -1.85], [0.72, -1.85]], BACK = [-0.45, 0.45];

/** The car, with jets of compressed air that lift it off the road. */
export async function loadCar(url: string, renderer: THREE.WebGLRenderer, light: Light, color = "#a5160f") {
  const parts = await loadParts(url);
  let env = surroundings(renderer, light), seen = "", since = 0, spin = 0, left = 0, lean = 0, nose = 0, dip = 0, burst = 0, was = 0;
  const look = () => light.uMid.value.getHexString() + light.uDisc.value.x.toFixed(1);
  seen = look();
  const { root, wheels, tail, materials } = coupe(parts, env, color), group = new THREE.Group(), pivot = new THREE.Group(), jets = jetsOf(renderer, light);
  // Rolls turn around the middle of the car, not its wheels.
  pivot.position.y = 0.62; root.position.y = -0.62; pivot.rotation.order = "YXZ";
  pivot.add(root);
  const sun = new THREE.DirectionalLight(), sky = new THREE.HemisphereLight();
  const patch = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 5.6).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: "varying vec2 v; void main() { v = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: "varying vec2 v; void main() { vec2 e = 1.0 - smoothstep(0.35, 1.0, abs(v)); gl_FragColor = vec4(0.03, 0.04, 0.06, 0.55 * e.x * e.y); }" }));
  patch.renderOrder = 11;
  const lamps = headlights(light);
  group.add(pivot, patch, lamps, sun, sun.target, sky);
  const from = new THREE.Vector3(), way = new THREE.Vector3(), turned = new THREE.Quaternion();
  /** Lets some air out of a nozzle, given where it is on the car and where it points. */
  const blow = (x: number, y: number, z: number, dx: number, dy: number, dz: number, big: number) => { pivot.getWorldQuaternion(turned); jets.puff(pivot.localToWorld(from.set(x, y - 0.62, z)), way.set(dx, dy, dz).applyQuaternion(turned), big); };
  return {
    group, jets: jets.points,
    /** A blast of air. Every jump after the first also rolls the car all the way over. */
    jump(roll: number) { burst = 0.4; if (roll) left += Math.PI * 2 * roll; },
    land(speed: number) { dip = Math.min(0.16, speed * 0.004); if (speed > 12) burst = Math.max(burst, 0.12); },
    /** `slope` is how much the road rises toward the front, in radians, and `high` is how far below the road is. */
    pose(dt: number, { x, y, z, heading, speed, wheel, slope, high, air, hovering, boost, rising }: { x: number; y: number; z: number; heading: number; speed: number; wheel: number; slope: number; high: number; air: boolean; /** Held up by its jets. */ hovering: boolean; boost: boolean; rising: number }) {
      group.position.set(x, y, z);
      group.rotation.y = heading;
      spin += (speed / WHEEL) * dt;
      wheels.forEach((w, i) => { w.turn.rotation.y = i < 2 ? wheel * 0.9 : 0; w.spin.rotation.x = spin * w.way; });
      tail.color.set(speed < was - 9 * dt && !air ? "#ff4030" : light.uNight.value > 0.5 ? "#d8281c" : "#8c1712");
      was = speed;
      left -= Math.sign(left) * Math.min(Math.abs(left), dt * (4.5 + Math.abs(left) * 0.9));
      const ease = Math.min(1, dt * 6);
      lean += ((air ? -wheel * (hovering ? 1 : 0.7) : THREE.MathUtils.clamp(wheel * speed * 0.003, -0.06, 0.06)) - lean) * ease;
      nose += ((air ? THREE.MathUtils.clamp(-rising * 0.009, -0.25, 0.2) : -slope) - nose) * Math.min(1, dt * (air ? 4 : 14));
      dip *= Math.exp(-dt * 7);
      pivot.position.y = 0.62 - dip;
      pivot.rotation.set(nose, 0, lean + left);
      patch.position.y = 0.03 - high;
      patch.rotation.x = air ? 0 : -slope;
      patch.scale.setScalar(Math.min(4, 1 + high / 20));
      lamps.visible = !air; lamps.rotation.x = -slope;
      group.updateMatrixWorld(true);
      jets.follow(group.position, dt);
      burst = Math.max(0, burst - dt);
      const lift = burst > 0 ? 5 : hovering ? 2 : 0;
      for (const [nx, nz] of UNDER) for (let i = 0; i < lift; i++) blow(nx, 0.2, nz, nx * 0.25, -1, 0, burst > 0 ? 1.25 : 0.8);
      if (boost) for (const nx of BACK) for (let i = 0; i < 4; i++) blow(nx, 0.38, -2.35, 0, 0, -1, 0.6);
      jets.step(dt, group.position, high);
      // New reflections when the light has changed.
      since += dt;
      if (since > 0.6 && look() !== seen) { since = 0; seen = look(); const old = env; env = surroundings(renderer, light); for (const m of materials) if ("envMap" in m && m.envMap) m.envMap = env; old.dispose(); }
      const n = light.uNight.value, s = light.uShade.value, b = light.uBeam.value;
      sun.color.setRGB(b.x, b.y, b.z); sun.intensity = 2.6;
      sun.position.copy(light.uSun.value).applyAxisAngle(new THREE.Vector3(0, 1, 0), -heading);
      sky.color.setRGB(s.x * 0.66 + n * 0.12, s.y * 0.74 + n * 0.11, s.z * 0.85 + n * 0.1); sky.groundColor.setRGB(s.x * 0.47 + n * 0.3, s.y * 0.44 + n * 0.22, s.z * 0.42 + n * 0.14); sky.intensity = 1.7;
    },
    dispose() {
      group.removeFromParent(); jets.dispose(); env.dispose();
      group.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
    },
  };
}
