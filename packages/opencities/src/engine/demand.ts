import * as THREE from "three";
import type { Hills } from "./hills.ts";
import type { Spot } from "./squares.ts";

type Square = { key: string; bytes: number; bounds: THREE.Box3 };

/** Square outlines use half meters north. The camera uses meters south. */
export function prepareDemand(spots: Spot[], hills?: Hills): Square[] {
  let height = 0;
  const ground = hills && Float32Array.from(hills.steps, (step) => (height += step) / 10);
  const level = (x: number, z: number, east: number, south: number) => {
    if (!hills || !ground) return [0, 0];
    const node = (v: number) => Math.min(hills.across - 1, Math.max(0, (v + hills.half) * (hills.across - 1) / (2 * hills.half)));
    let low = Infinity, high = -Infinity;
    // Each terrain triangle is bounded by the heights at its grid corners.
    for (let j = Math.floor(node(z)); j <= Math.ceil(node(south)); j++) {
      for (let i = Math.floor(node(x)); i <= Math.ceil(node(east)); i++) {
        const y = ground[j * hills.across + i];
        low = Math.min(low, y); high = Math.max(high, y);
      }
    }
    return [low, high];
  };
  return spots.map(({ key, bytes, box: [west, north0, east, north1], high, d, o }) => {
    const x = west / 2, z = -north1 / 2, right = east / 2, far = -north0 / 2;
    const [low, groundTop] = level(x, z, right, far);
    return {
      key, bytes: bytes ?? 6_000_000,
      bounds: new THREE.Box3(new THREE.Vector3(x, d || o ? Math.min(low, 0) : low, z), new THREE.Vector3(right, Math.max(groundTop + high, high) + 10, far)),
    };
  });
}

/** Use the actual projection, including lens offset and the ground near the lower edge. */
export function demandFor(squares: Square[], camera: THREE.PerspectiveCamera, focus: THREE.Vector3, goal: THREE.Vector3, far: number) {
  const projection = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const frustum = new THREE.Frustum().setFromProjectionMatrix(projection);
  const next = new THREE.Vector3().subVectors(goal, focus).clampLength(0, 800).add(focus);
  const distance = (p: THREE.Vector3, { min, max }: THREE.Box3) => Math.hypot(Math.max(min.x - p.x, p.x - max.x, 0), Math.max(min.z - p.z, p.z - max.z, 0));
  const seen = [], warm = [], ahead = [];
  for (const square of squares) {
    const { bounds } = square, eyes = bounds.distanceToPoint(camera.position);
    const now = distance(focus, bounds), soon = distance(next, bounds);
    if (eyes <= far && frustum.intersectsBox(bounds)) seen.push({ square, score: eyes + now * 0.3 });
    else if (Math.min(eyes, now, soon) < 1000) {
      const candidate = { square, score: soon + eyes * 0.25 };
      if (soon < 400 && soon + 80 < now) ahead.push(candidate);
      warm.push(candidate);
    }
  }
  const sorted = <T extends { score: number }>(items: T[]) => items.sort((a, b) => a.score - b.score);
  const nextThree = sorted(ahead).slice(0, 3);
  return {
    ranked: [...sorted(seen), ...nextThree].map(({ square: { key, bytes } }) => ({ key, bytes })),
    warm: sorted(warm).filter((s) => !nextThree.includes(s)).slice(0, 6).map(({ square }) => square.key),
  };
}
