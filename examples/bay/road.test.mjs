import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import * as THREE from "three";
import { flatten } from "../../packages/opencities/src/engine/data.ts";
import { terrainFragment, terrainVertex } from "../../packages/opencities/src/engine/shaders.ts";
import { writeProfile } from "./profile.mjs";
import { createRoad } from "./road.mjs";
import { makeRoute } from "./trip.mjs";

const points = JSON.parse(await readFile(new URL("route.json", import.meta.url), "utf8"));
const route = makeRoute(points);
const bridge = [37.811, -122.342], oakland = [37.8044, -122.2712];
const scratch = await mkdtemp(join(tmpdir(), "bay-drive-"));
let profile;
test.before(async () => {
  await writeProfile(scratch);
  profile = JSON.parse(await readFile(join(scratch, "profile.json"), "utf8"));
});
test.after(async () => rm(scratch, { recursive: true, force: true }));

test("the road follows the low West Span, crosses Yerba Buena below the surface and keeps a common sea datum", () => {
  const road = createRoad(route, profile);
  assert.equal(profile.samples[0][0], 0);
  assert.ok(Math.abs(profile.samples.at(-1)[0] - route.total) < 0.01);
  assert.ok(profile.samples.length < 1200);
  assert.ok(road.height(0) > 3 && road.height(0) < 8);
  assert.ok(road.height(1420) < 35, "the eastbound ramp stays below the adjacent elevated carriageway");
  assert.ok(road.height(3000) > 65 && road.height(3000) < 68);
  assert.ok(road.height(5000) > 54 && road.height(5000) < 59);
  assert.ok(road.height(8000) > 22 && road.height(8000) < 25);
  assert.ok(road.height(11150) < 8, "the approach stays on the lower road at the crossing");
  assert.equal(road.tunnel(4700), false);
  assert.equal(road.tunnel(5000), true);
  assert.equal(road.tunnel(5250), false);
  assert.ok(Math.abs(road.localHeight(11600, bridge) - road.height(11600)) < 0.01);
  assert.ok(Math.abs(road.localHeight(11600, oakland) - road.height(11600) + profile.areas[2].datum) < 0.01);
  for (const [from, to] of [[1350, 1450], [4800, 5150], [11550, 11650]]) {
    for (let m = from; m < to; m++) assert.ok(Math.abs(road.height(m + 1) - road.height(m)) < 0.19, `grade at ${m}`);
  }
});

test("the mounted tunnel provides a driveable surface and roof along the shared geographic track", () => {
  const road = createRoad(route, profile);
  const scene = new THREE.Scene();
  const remove = road.mount(scene, bridge);
  const [east, north] = flatten(bridge)(route.at(5000));
  scene.updateMatrixWorld(true);
  const asphalt = scene.getObjectsByProperty("name", "Bay road surface");
  const tunnel = scene.getObjectsByProperty("name", "Yerba Buena tunnel lining");
  assert.ok(asphalt.length && tunnel.length);
  assert.ok(scene.getObjectsByProperty("name", "Bay road markings").length);
  assert.ok(scene.getObjectsByProperty("name", "Bay road guardrails").length);
  const surface = road.localHeight(5000, bridge);
  const origin = new THREE.Vector3(east / 2, surface + 2.6, -north / 2);
  const down = new THREE.Raycaster(origin, new THREE.Vector3(0, -1, 0));
  const up = new THREE.Raycaster(origin, new THREE.Vector3(0, 1, 0));
  assert.ok(Math.abs(down.intersectObjects(asphalt)[0].point.y - surface) < 0.14);
  const clearance = up.intersectObjects(tunnel)[0].point.y - surface;
  assert.ok(clearance > 5 && clearance < 7);
  assert.ok(!asphalt.some(mesh => mesh.geometry.boundingBox.min.x < -6000));
  remove();
  assert.equal(scene.children.length, 0);
});

test("clears the portal opening while mounted and releases the road resources once", () => {
  const road = createRoad(route, profile), scene = new THREE.Scene();
  const terrain = new THREE.ShaderMaterial({ vertexShader: terrainVertex, fragmentShader: terrainFragment, uniforms: { uPaint: { value: null } } });
  scene.add(new THREE.Mesh(new THREE.BufferGeometry(), terrain));
  const remove = road.mount(scene, bridge), geometry = new Set(), materials = new Set();
  scene.children.at(-1).traverse(object => {
    if (object.geometry) geometry.add(object.geometry);
    if (object.material) materials.add(object.material);
  });
  let geometryDisposed = 0, materialsDisposed = 0;
  for (const g of geometry) g.addEventListener("dispose", () => geometryDisposed++);
  for (const m of materials) m.addEventListener("dispose", () => materialsDisposed++);
  assert.match(terrain.fragmentShader, /bayPortal/);
  remove();
  remove();
  assert.equal(geometryDisposed, geometry.size);
  assert.equal(materialsDisposed, materials.size);
  assert.equal(terrain.fragmentShader, terrainFragment);
  assert.equal(scene.children.length, 1);
  terrain.dispose();
});

test("roadway supports the parked car and the chase camera beyond both route endpoints", () => {
  const road = createRoad(route, profile);
  for (const [area, meters, interior, extra] of [[profile.areas[0], 0, 4, 10], [profile.areas[2], route.total, route.total - 4, 15]]) {
    const scene = new THREE.Scene(), remove = road.mount(scene, area.center), local = flatten(area.center);
    const [x, y] = local(route.at(meters)), [a, b] = local(route.at(interior)), length = Math.hypot(x - a, y - b);
    const at = new THREE.Vector3(x / 2 + extra * (x - a) / length, road.localHeight(meters, area.center) + 3, -y / 2 - extra * (y - b) / length);
    scene.updateMatrixWorld(true);
    const ray = new THREE.Raycaster(at, new THREE.Vector3(0, -1, 0));
    assert.ok(ray.intersectObjects(scene.getObjectsByProperty("name", "Bay road surface")).length);
    remove();
  }
});
