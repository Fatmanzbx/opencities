import * as THREE from "three";
import type { buildLight } from "../light.ts";

const MANY = 1600, LIFE = 0.75;

/** White puffs of compressed air. They stay where they were let out, and spread when they meet the ground. `color` makes them something else, such as sparkles, which also keep their color after dark. */
export function jetsOf(renderer: THREE.WebGLRenderer, light: ReturnType<typeof buildLight>["uniforms"], color?: [number, number, number]) {
  const at = new Float32Array(MANY * 3), age = new Float32Array(MANY).fill(9), size = new Float32Array(MANY), move = new Float32Array(MANY * 3), g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(at, 3)); g.setAttribute("aAge", new THREE.BufferAttribute(age, 1)); g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uHigh: { value: 900 }, uNight: light.uNight, uColor: { value: new THREE.Vector3(...(color ?? [0.97, 0.985, 1])) }, uKeep: { value: color ? 0.7 : 0 } },
    vertexShader: "attribute float aAge, aSize; uniform float uHigh; varying float vAge; void main() { vAge = aAge; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = aAge < 1.0 ? min(400.0, aSize * (0.35 + 1.9 * aAge) * projectionMatrix[1][1] * uHigh * 0.5 / max(0.5, -p.z)) : 0.0; }",
    fragmentShader: "uniform float uNight, uKeep; uniform vec3 uColor; varying float vAge; void main() { if (vAge >= 1.0) discard; float r = length(gl_PointCoord * 2.0 - 1.0), a = (1.0 - smoothstep(0.1, 1.0, r)) * pow(1.0 - vAge, 1.6) * 0.42; gl_FragColor = vec4(mix(uColor, mix(vec3(0.5, 0.55, 0.66), uColor, uKeep), uNight), a * (1.0 + uKeep)); }",
  });
  const points = new THREE.Points(g, material);
  points.frustumCulled = false;
  points.renderOrder = 22;
  const was = new THREE.Vector3(), moved = new THREE.Vector3();
  let next = 0, began = false, pace = 0;
  const loose = () => (Math.random() - 0.5) * 2;
  return {
    points,
    /** Where the car is now. Puffs are spread over the way it came since the last step, so a fast car leaves streams instead of dots. */
    follow(car: THREE.Vector3, dt: number) { if (began && dt) moved.subVectors(car, was); if (!began || moved.length() > 12) moved.set(0, 0, 0); began = true; was.copy(car); pace = dt ? 1 / dt : 0; },
    /** `speed` is how fast it leaves, in meters per second. Air under pressure leaves at 15. */
    puff(from: THREE.Vector3, way: THREE.Vector3, big: number, speed = 15) {
      const i = next++ % MANY, k = i * 3, fast = speed * (1 + Math.random() * 0.4), wide = Math.min(1.6, speed * 0.4), back = Math.random(), along = pace * 0.55;
      at[k] = from.x + way.x * back * 0.5 - moved.x * back; at[k + 1] = from.y + way.y * back * 0.5 - moved.y * back; at[k + 2] = from.z + way.z * back * 0.5 - moved.z * back;
      move[k] = way.x * fast + loose() * wide + moved.x * along; move[k + 1] = way.y * fast + loose() * wide + moved.y * along; move[k + 2] = way.z * fast + loose() * wide + moved.z * along;
      age[i] = 0; size[i] = big * (0.7 + Math.random() * 0.5);
    },
    step(dt: number, car: THREE.Vector3, high: number) {
      const floor = car.y - high + 0.15, slow = Math.exp(-dt * 4);
      for (let i = 0; i < MANY; i++) {
        if (age[i] >= 1) continue;
        const k = i * 3;
        age[i] += dt / LIFE;
        for (let j = 0; j < 3; j++) { at[k + j] += move[k + j] * dt; move[k + j] *= slow; }
        if (at[k + 1] < floor && at[k + 1] > floor - 2) { at[k + 1] = floor; const out = Math.abs(move[k + 1]) * 0.7, a = Math.atan2(at[k] - car.x, at[k + 2] - car.z) + loose() * 0.5; move[k] += Math.sin(a) * out; move[k + 2] += Math.cos(a) * out; move[k + 1] = 0.4; }
      }
      renderer.getDrawingBufferSize(SIZE);
      material.uniforms.uHigh.value = SIZE.y;
      for (const n of ["position", "aAge", "aSize"]) g.attributes[n].needsUpdate = true;
    },
    dispose() { points.removeFromParent(); g.dispose(); material.dispose(); },
  };
}
const SIZE = new THREE.Vector2();
