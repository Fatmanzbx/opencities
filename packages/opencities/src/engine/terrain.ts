import * as THREE from "three";
import type { Ground, Hills } from "./hills.ts";

export const PATCH_CELLS = 32;
const COARSE_STEP = 4;
const MAX_FINE = 9;

type Bounds = { x0: number; z0: number; x1: number; z1: number };
type Point = { x: number; z: number };

const geometryOf = (positions: Float32Array, normals: Float32Array, indices: Uint16Array | Uint32Array) =>
  new THREE.BufferGeometry()
    .setAttribute("position", new THREE.BufferAttribute(positions, 3))
    .setAttribute("normal", new THREE.BufferAttribute(normals, 3))
    .setIndex(new THREE.BufferAttribute(indices, 1));

export function terrainGrid({ half, across }: Hills, heights: Float32Array) {
  const last = across - 1, cell = (2 * half) / last;
  const at = (i: number, j: number) => heights[Math.min(last, Math.max(0, j)) * across + Math.min(last, Math.max(0, i))];
  const vertex = (position: Float32Array | number[], normal: Float32Array | number[], k: number, i: number, j: number) => {
    position[k] = i * cell - half;
    position[k + 1] = at(i, j);
    position[k + 2] = j * cell - half;
    const x = at(i - 1, j) - at(i + 1, j), z = at(i, j - 1) - at(i, j + 1), long = Math.sqrt(x * x + 4 * cell * cell + z * z);
    normal[k] = x / long;
    normal[k + 1] = 2 * cell / long;
    normal[k + 2] = z / long;
  };

  function exact({ x0, z0, x1, z1 }: Bounds, compact = false) {
    const width = x1 - x0 + 1, depth = z1 - z0 + 1;
    const positions = new Float32Array(width * depth * 3), normals = new Float32Array(positions.length);
    const indices = new (compact ? Uint16Array : Uint32Array)((width - 1) * (depth - 1) * 6);
    let k = 0;
    for (let j = 0; j < depth; j++) for (let i = 0; i < width; i++) {
      const a = j * width + i;
      vertex(positions, normals, a * 3, x0 + i, z0 + j);
      if (i + 1 === width || j + 1 === depth) continue;
      const d = a + width;
      indices[k++] = a;
      indices[k++] = d;
      indices[k++] = a + 1;
      indices[k++] = a + 1;
      indices[k++] = d;
      indices[k++] = d + 1;
    }
    return geometryOf(positions, normals, indices);
  }

  function coarse({ x0, z0, x1, z1 }: Bounds, ground: Ground) {
    const positions: number[] = [], normals: number[] = [], indices: number[] = [];
    const seen = new Map<number, number>();
    const corner = (i: number, j: number) => {
      const key = j * across + i;
      const prior = seen.get(key);
      if (prior !== undefined) return prior;
      const next = positions.length / 3;
      vertex(positions, normals, next * 3, i, j);
      seen.set(key, next);
      return next;
    };
    for (let z = z0; z < z1; z += COARSE_STEP) for (let x = x0; x < x1; x += COARSE_STEP) {
      const east = Math.min(x + COARSE_STEP, x1), south = Math.min(z + COARSE_STEP, z1);
      const a = corner(x, z), b = corner(east, z), d = corner(x, south), e = corner(east, south);
      if (x !== x0 && z !== z0 && east !== x1 && south !== z1) {
        indices.push(a, d, b, b, d, e);
        continue;
      }
      // Every perimeter sample remains on both levels of detail. Fan each
      // boundary cell toward its center so the edge segments are never skipped.
      const ring = [a];
      if (x === x0) for (let j = z + 1; j < south; j++) ring.push(corner(x, j));
      ring.push(d);
      if (south === z1) for (let i = x + 1; i < east; i++) ring.push(corner(i, south));
      ring.push(e);
      if (east === x1) for (let j = south - 1; j > z; j--) ring.push(corner(east, j));
      ring.push(b);
      if (z === z0) for (let i = east - 1; i > x; i--) ring.push(corner(i, z));
      const midX = (x + east) * cell / 2 - half, midZ = (z + south) * cell / 2 - half;
      const nx = ground(midX - cell, midZ) - ground(midX + cell, midZ);
      const nz = ground(midX, midZ - cell) - ground(midX, midZ + cell), length = Math.hypot(nx, 2 * cell, nz);
      const middle = positions.length / 3;
      positions.push(midX, ground(midX, midZ), midZ);
      normals.push(nx / length, 2 * cell / length, nz / length);
      for (let i = 0; i < ring.length; i++) indices.push(middle, ring[i], ring[(i + 1) % ring.length]);
    }
    return geometryOf(new Float32Array(positions), new Float32Array(normals), new Uint16Array(indices));
  }

  return { exact, coarse };
}

function distanceTo({ min, max }: THREE.Box3, { x, z }: Point) {
  return Math.hypot(Math.max(min.x - x, 0, x - max.x), Math.max(min.z - z, 0, z - max.z));
}

export function terrainPatches(hills: Hills, grid: ReturnType<typeof terrainGrid>, ground: Ground, material: THREE.ShaderMaterial) {
  const mesh = new THREE.Group(), last = hills.across - 1;
  const patches: { bounds: Bounds; mesh: THREE.Mesh; fine: boolean }[] = [];
  let closed = false, close = false;
  for (let z = 0; z < last; z += PATCH_CELLS) for (let x = 0; x < last; x += PATCH_CELLS) {
    const bounds = { x0: x, z0: z, x1: Math.min(last, x + PATCH_CELLS), z1: Math.min(last, z + PATCH_CELLS) };
    const geometry = grid.coarse(bounds, ground);
    geometry.computeBoundingBox();
    const patch = new THREE.Mesh(geometry, material);
    patch.renderOrder = 5;
    mesh.add(patch);
    patches.push({ bounds, mesh: patch, fine: false });
  }

  return {
    mesh,
    follow(eye: Point, target: Point, distance: number) {
      if (closed) return;
      close = distance <= (close ? 2000 : 1700);
      const radius = Math.min(780, 360 + distance / 3), wanted = new Set<number>();
      if (close) {
        const sorted = patches.map((patch, i) => {
          const box = patch.mesh.geometry.boundingBox!;
          const away = Math.min(distanceTo(box, target), distanceTo(box, eye) + 160);
          // Retain patches a little longer at the edge of the radius without
          // giving a resident neighbor priority over the ground under the target.
          return { i, away: away === 0 ? -1 : Math.max(0, away - (patch.fine ? 48 : 0)) };
        }).filter(({ away }) => away <= radius).sort((a, b) => a.away - b.away);
        for (const { i } of sorted.slice(0, MAX_FINE)) wanted.add(i);
      }
      patches.forEach((patch, i) => {
        const fine = wanted.has(i);
        if (fine === patch.fine) return;
        const g = fine ? grid.exact(patch.bounds, true) : grid.coarse(patch.bounds, ground);
        g.computeBoundingBox();
        patch.mesh.geometry.dispose();
        patch.mesh.geometry = g;
        patch.fine = fine;
      });
    },
    status() {
      let fine = 0, bytes = 0;
      for (const patch of patches) {
        fine += Number(patch.fine);
        const g = patch.mesh.geometry;
        bytes += g.index!.array.byteLength + g.attributes.position.array.byteLength + g.attributes.normal.array.byteLength;
      }
      return { fine, coarse: patches.length - fine, bytes, pending: 0 };
    },
    dispose() {
      if (closed) return;
      closed = true;
      for (const patch of patches) patch.mesh.geometry.dispose();
      patches.length = 0;
      mesh.clear();
      material.dispose();
    },
  };
}
