import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as THREE from "three";
import { buildCity } from "../src/engine/build.ts";
import { buildHills, groundOf } from "../src/engine/hills.ts";
import { STYLES } from "../src/engine/styles.ts";

const data = JSON.parse(readFileSync(new URL("../../../places/us/philadelphia/scene.json", import.meta.url), "utf8"));
const hills = data.hills;
const at = (x, z) => new THREE.Vector3(x, 60, z);
const within = (mesh, x, z) => {
  const { min, max } = mesh.geometry.boundingBox;
  return min.x < x && min.z < z && max.x > x && max.z > z;
};
const covering = (mesh, x, z) => mesh.children.find(child => within(child, x, z));
const bytes = (g) => g.index.array.byteLength + g.attributes.position.array.byteLength + g.attributes.normal.array.byteLength;
const disposed = (object) => {
  let count = 0;
  object.addEventListener("dispose", () => count++);
  return () => count;
};
const land = t => {
  const terrain = buildHills(hills, [], {}, false, false, true);
  t.after(terrain.dispose);
  return terrain;
};

/** All used vertices and segments on one boundary, including interpolated lighting inputs. */
function boundary(mesh, axis, value) {
  const { index, attributes: { position, normal } } = mesh.geometry;
  const atAxis = axis === "x" ? i => position.getX(i) : i => position.getZ(i);
  const along = axis === "x" ? i => position.getZ(i) : i => position.getX(i);
  const edges = new Set(), vertices = new Map(), vertex = i => {
    const p = [position.getX(i), position.getY(i), position.getZ(i)];
    const n = [normal.getX(i), normal.getY(i), normal.getZ(i)];
    vertices.set(along(i), [...p, ...n]);
  };
  for (let i = 0; i < index.count; i += 3) {
    const tri = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    for (let k = 0; k < 3; k++) {
      const a = tri[k], b = tri[(k + 1) % 3];
      if (atAxis(a) !== value || atAxis(b) !== value) continue;
      vertex(a);
      vertex(b);
      edges.add([along(a), along(b)].sort((a, b) => a - b).join(","));
    }
  }
  return { edges: [...edges].sort(), vertices: [...vertices.entries()].sort((a, b) => a[0] - b[0]) };
}

test("starts Philadelphia with a smaller coarse mesh across the complete 198-wide grid", t => {
  const terrain = land(t), { mesh } = terrain;
  const legacy = buildHills(hills, [], {});
  t.after(() => {
    legacy.dispose();
    legacy.mesh.geometry.dispose();
    legacy.mesh.material.dispose();
  });
  assert.equal(hills.across, 198);
  assert.equal(mesh.children.length, 49);
  const { fine, coarse, bytes: resident, pending } = terrain.status();
  assert.deepEqual({ fine, coarse, pending }, { fine: 0, coarse: 49, pending: 0 });
  assert.equal(resident, mesh.children.reduce((sum, child) => sum + bytes(child.geometry), 0));
  assert.ok(resident < bytes(legacy.mesh.geometry) * 0.4);
  const corner = covering(mesh, 3100, 3100).geometry.boundingBox;
  const cell = 2 * hills.half / (hills.across - 1);
  assert.ok(Math.abs(corner.max.x - corner.min.x - 5 * cell) < 0.001);
  assert.ok(Math.abs(corner.max.z - corner.min.z - 5 * cell) < 0.001);
  assert.equal(corner.max.x, hills.half);
  assert.equal(corner.max.z, hills.half);
});

test("keeps every shared segment, height and normal identical when a fine patch meets a coarse one", t => {
  const terrain = land(t), { mesh } = terrain;
  terrain.follow(at(-3050, -3050), at(-3050, -3050), 60);
  const near = covering(mesh, -3050, -3050), next = covering(mesh, -1500, -3050);
  assert.equal(near.geometry.attributes.position.count, 33 * 33);
  assert.ok(next.geometry.attributes.position.count < 33 * 33);
  const edge = near.geometry.boundingBox.max.x;
  assert.equal(edge, next.geometry.boundingBox.min.x);
  const seam = boundary(near, "x", edge);
  assert.equal(seam.vertices.length, 33);
  assert.equal(seam.edges.length, 32);
  assert.deepEqual(boundary(next, "x", edge), seam);
  const down = covering(mesh, -3050, -1500), bottom = near.geometry.boundingBox.max.z;
  assert.equal(down.geometry.boundingBox.min.z, bottom);
  assert.deepEqual(boundary(down, "z", bottom), boundary(near, "z", bottom));

  terrain.follow(at(3100, 3100), at(3100, 3100), 60);
  const last = covering(mesh, 3100, 3100), previous = covering(mesh, 2800, 3100);
  assert.equal(last.geometry.attributes.position.count, 6 * 6);
  const shortSeam = boundary(last, "x", last.geometry.boundingBox.min.x);
  assert.equal(shortSeam.edges.length, 5);
  assert.deepEqual(boundary(previous, "x", last.geometry.boundingBox.min.x), shortSeam);
});

test("matches ground and footing under the player while refining only nearby patches", t => {
  const terrain = land(t), { mesh } = terrain;
  const x = 3100.22, z = -3043.15;
  terrain.follow(at(x + 8, z + 5), at(x, z), 60);
  const ray = new THREE.Raycaster(new THREE.Vector3(x, 1000, z), new THREE.Vector3(0, -1, 0));
  const [hit] = ray.intersectObject(mesh);
  assert.ok(hit);
  assert.ok(Math.abs(hit.point.y - groundOf(hills)(x, z)) < 0.001);
  assert.ok(terrain.status().fine > 0 && terrain.status().fine < 49);
});

test("releases fine geometry on movement and zoom out and disposes all remaining patch resources once", t => {
  const terrain = land(t), { mesh } = terrain;
  const coarseBytes = terrain.status().bytes;
  const near = at(-2500, -2500), far = at(2750, 2750);
  terrain.follow(near, near, 60);
  const first = covering(mesh, near.x, near.z);
  const geometry = first.geometry, freed = disposed(geometry);
  assert.ok(terrain.status().bytes > coarseBytes);
  terrain.follow(near, near, 60);
  assert.equal(first.geometry, geometry);

  terrain.follow(far, far, 60);
  assert.notEqual(first.geometry, geometry);
  assert.equal(freed(), 1);
  assert.ok(terrain.status().fine > 0);
  terrain.follow(far, far, 2600);
  assert.deepEqual(terrain.status(), { fine: 0, coarse: 49, bytes: coarseBytes, pending: 0 });

  const owned = mesh.children.map(child => disposed(child.geometry));
  const material = disposed(mesh.children[0].material);
  terrain.dispose();
  terrain.dispose();
  terrain.follow(near, near, 60);
  assert.deepEqual(terrain.status(), { fine: 0, coarse: 0, bytes: 0, pending: 0 });
  assert.ok(owned.every(count => count() === 1));
  assert.equal(material(), 1);
});

test("buildCity follows the target for streamed terrain and leaves other places on the existing mesh", async t => {
  globalThis.matchMedia = () => ({ matches: false });
  globalThis.innerWidth = 1200;
  const base = { reach: data.reach, hills, buildings: [], stadiums: [], roads: [], green: [], water: [], land: [], piers: [], islands: [] };
  const extras = { base: "", photos: null };
  const streamed = await buildCity(base, STYLES.washington, { ...extras, stream: true }, async () => {});
  const other = await buildCity(base, STYLES.washington, extras, async () => {});
  t.after(() => { streamed.dispose(); other.dispose(); });
  assert.equal(other.terrainStatus(), null);
  assert.equal(other.scene.children.find(o => o.renderOrder === 5).geometry.attributes.position.count, 198 ** 2);
  assert.equal(streamed.terrainStatus().fine, 0);
  streamed.follow(at(-1500, 1100), at(-1490, 1110), 60);
  assert.ok(streamed.terrainStatus().fine > 0);
  const old = streamed.terrainStatus().bytes;
  streamed.follow(at(-1500, 1100), at(-1490, 1110), 2300);
  assert.ok(streamed.terrainStatus().bytes < old);
});

test("terrain uses the high resolution photo tiles only when the atlas is present", () => {
  const atlas = { value: new THREE.Texture() };
  const tiled = buildHills(hills, [], { uPhotoAtlas: atlas }, false, false, true);
  const ordinary = buildHills(hills, [], {});
  try {
    assert.equal(tiled.mesh.children[0].material.defines.STREAMED_SCENERY, 1);
    assert.equal(tiled.mesh.children[0].material.uniforms.uPhotoAtlas, atlas);
    assert.equal(ordinary.mesh.material.defines.STREAMED_SCENERY, undefined);
  } finally {
    tiled.dispose();
    ordinary.mesh.geometry.dispose();
    ordinary.mesh.material.dispose();
    ordinary.dispose();
    atlas.value.dispose();
  }
});

test("mountain rock shading works with and without terrain streaming", () => {
  for (const stream of [false, true]) {
    const terrain = buildHills(hills, [], {}, true, true, stream, "#645342");
    const { material, geometry } = stream ? terrain.mesh.children[0] : terrain.mesh;
    try {
      assert.equal(material.defines.ROCK, 1);
      assert.equal(material.uniforms.uRock.value.getHexString(), "645342");
    } finally {
      if (!stream) geometry.dispose();
      material.dispose();
      terrain.dispose();
    }
  }
});
