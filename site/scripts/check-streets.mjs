// Run against the running site with CHANNEL=chrome node site/scripts/check-streets.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const site = process.env.SITE ?? "http://localhost:3517";
const browser = await chromium.launch({ channel: process.env.CHANNEL, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 800 }, isMobile: width < 700, hasTouch: width < 700, reducedMotion: "reduce" });
    const errors = [], full = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (/THREE.WebGLProgram|WebGL: INVALID/.test(m.text())) errors.push(m.text()); });
    page.on("request", (r) => {
      const path = new URL(r.url()).pathname;
      if (/\/(scene\.json|trees\.bin|(near|mid|far)(-small)?\.webp)$/.test(path)) full.push(path);
    });
    await page.goto(site + "/places/index.json");
    await page.evaluate(async () => {
      document.body.innerHTML = '<main style="position:fixed;inset:0"></main>';
      const { mountCity } = await import("/opencities.js");
      await new Promise((resolve, reject) => {
        window.unmount = mountCity("main", { place: "us/philadelphia", base: "/places", onError: reject, onTileError: (failed) => { window.tileError = failed; }, onReady: (city) => { window.city = city; resolve(); } });
      });
      window.player = await city.explore("/avatars", "a");
    });
    const settled = async (action) => {
      // go() finishes once the landing is safe. The next draw changes the view and its requests.
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      await page.waitForFunction(() => !city.tileStatus()?.pending.length && !city.sceneryStatus?.()?.pending.length);
      const state = await page.evaluate(() => ({
        buildings: city.tileStatus(), scenery: city.sceneryStatus?.(), terrain: city.terrainStatus?.(),
        total: city.place.squares.spots.length,
      }));
      const { buildings, scenery, terrain, total } = state;
      assert(buildings && buildings.active.length > 0 && buildings.active.length < total, action + " should keep a local set of buildings");
      assert(scenery?.active.some((k) => k.startsWith("tree_")), "nearby trees should load");
      const photos = scenery.active.filter((k) => k.startsWith("photo_"));
      assert(photos.length > 0 && photos.length <= 16, "high resolution tiles should fit the atlas");
      assert(scenery.bytes <= (width < 700 ? 9 : 12) * 1024 * 1024);
      assert(terrain?.fine > 0 && terrain.coarse > 0, "only nearby ground needs full detail");
      assert.deepEqual([...buildings.failed, ...scenery.failed], []);
      assert.deepEqual(full, [], "street mode should not fetch whole-place maps, trees or sharp photos");
      console.log(width, action, buildings.active.length, "of", total, "building squares,", scenery.active.length, "scenery tiles,", terrain.fine, "fine terrain patches");
      return state;
    };
    const start = await settled("walking");
    const advance = async () => {
      const before = await page.evaluate(() => { player.held.add("up"); return player.at.toArray(); });
      await page.waitForFunction(([x, , z]) => Math.hypot(player.at.x - x, player.at.z - z) > 0.5, before, { timeout: 6000 });
      await page.evaluate(() => player.held.delete("up"));
    };
    await advance();
    assert(await page.evaluate(async () => {
      let driving = false;
      player.watch((state) => { driving = state.driving; });
      await player.drive("/drive/car.bin");
      return driving;
    }), "the player should enter the car");
    await advance();
    await settled("driving");
    // A missing trunk at the destination must keep the car on safe ground.
    const before = await page.evaluate(() => player.at.toArray());
    const trees = "**/scenery-*/tree_*.bin";
    let blocked = 0;
    await page.route(trees, (r) => { blocked++; return r.fulfill({ status: 503 }); });
    assert.equal(await page.evaluate(() => player.go(-1800, 1100)), false);
    assert(blocked >= 2);
    await page.waitForFunction(() => window.tileError);
    assert.deepEqual(await page.evaluate(() => player.at.toArray()), before);
    await page.unroute(trees);
    assert(await page.evaluate(() => { city.retryTiles(); return player.go(-1800, 1100); }));
    await page.waitForFunction(() => !window.tileError);
    await page.waitForFunction(() => Math.hypot(player.at.x + 1800, player.at.z - 1100) < 200);
    const end = await settled("new neighborhood");
    for (const layer of ["buildings", "scenery"]) {
      assert(start[layer].active.some((k) => !end[layer].active.includes(k)), layer + " should release distant data");
      assert(end[layer].active.some((k) => !start[layer].active.includes(k)), layer + " should load new data");
    }
    await page.evaluate(() => { city.leave(); city.reset(); });
    await page.waitForFunction(() => city.tileStatus()?.active.length > 0);
    await page.evaluate(() => unmount());
    assert.equal(await page.locator("canvas").count(), 0);
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}
