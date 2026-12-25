// Run against the running site with CHANNEL=chrome node site/scripts/check-streets.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

// For a second map, supply a target street well outside its starting neighborhood.
const [place = "us/philadelphia", east = "-1800", south = "1100"] = process.argv.slice(2);
const site = process.env.SITE ?? "http://localhost:3517";
// Trees and sharp photos may also load by tiles. Without them, the whole-place files are expected.
const { squares: { scenery: tiled } } = await (await fetch(site + "/places/" + place + "/place.json")).json();
const browser = await chromium.launch({ channel: process.env.CHANNEL, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 800 }, isMobile: width < 700, hasTouch: width < 700, reducedMotion: "reduce" });
    const errors = [], full = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (/THREE.WebGLProgram|WebGL: INVALID/.test(m.text())) errors.push(m.text()); });
    page.on("request", (r) => {
      const path = new URL(r.url()).pathname;
      if ((tiled ? /\/(scene\.json|trees\.bin|(near|mid|far)(-small)?\.webp)$/ : /\/scene\.json$/).test(path)) full.push(path);
    });
    // Exhaust the retries for one aerial image while the rest of the map stays usable.
    const image = "**/near-first.webp";
    let attempts = 0, offline = true;
    if (tiled) await page.route(image, (route) => {
      attempts++;
      return offline ? route.fulfill({ status: 503 }) : route.continue();
    });
    await page.addInitScript(() => { delete AbortSignal.any; });
    await page.goto(site + "/places/index.json");
    await page.evaluate(async ({ place, east, south }) => {
      window.destination = [Number(east), Number(south)];
      document.body.innerHTML = '<main style="position:fixed;inset:0"></main>';
      const { mountCity } = await import("/opencities.js");
      await new Promise((resolve, reject) => {
        window.unmount = mountCity("main", { place, requireSquares: place.startsWith("regions/"), base: "/places", onError: reject, onTileError: (failed) => { window.tileError = failed; }, onReady: (city) => { window.city = city; resolve(); } });
      });
    }, { place, east, south });
    if (tiled) {
      await page.waitForFunction(() => window.tileError && city.sceneryStatus().failed.includes("first_0"));
      assert.equal(attempts, 3);
      offline = false;
      await page.evaluate(() => {
        window.dispatchEvent(new Event("online"));
        window.dispatchEvent(new Event("online"));
      });
      await page.waitForFunction(() => !window.tileError && city.sceneryStatus().active.includes("first_0"));
      assert.equal(attempts, 4, "reconnecting should heal the missing image once without a click");
    }
    await page.evaluate(async () => {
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
      if (tiled) {
        assert(scenery?.active.some((k) => k.startsWith("tree_")), "nearby trees should load");
        const photos = scenery.active.filter((k) => k.startsWith("photo_"));
        assert(photos.length > 0 && photos.length <= 16, "high resolution tiles should fit the atlas");
        assert(scenery.bytes <= (width < 700 ? 9 : 12) * 1024 * 1024);
      }
      assert(terrain?.fine > 0 && terrain.coarse > 0, "only nearby ground needs full detail");
      assert.deepEqual([...buildings.failed, ...(scenery?.failed ?? [])], []);
      assert.deepEqual(full, [], "street mode should not fetch whole-place maps, trees or sharp photos");
      console.log(width, action, buildings.active.length, "of", total, "building squares,", scenery?.active.length ?? 0, "scenery tiles,", terrain.fine, "fine terrain patches");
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
      await player.use("coupe", "blue", "/drive/car.bin");
      return driving;
    }), "the player should enter the car");
    await advance();
    await settled("driving");
    await page.evaluate(() => player.use("carpet", "red", "/drive/car.bin"));
    await advance();
    await settled("riding");
    await page.evaluate(() => player.use("coupe", "blue", "/drive/car.bin"));
    await settled("back in car");
    // A missing trunk or wall at the destination must keep the car on safe ground.
    const trees = tiled ? "**/scenery-*/tree_*.bin" : (url) => url.pathname.startsWith("/places/" + place + "/") && /\/(squares\/.*|scene)\.json$/.test(url.pathname);
    let blocked = 0;
    await page.route(trees, (r) => { blocked++; return r.fulfill({ status: 503 }); });
    // Compare inside the jump. The car can coast between browser calls.
    const jump = await page.evaluate(async () => {
      const before = player.at.toArray();
      const arrived = await player.go(...destination);
      return { before, arrived, after: player.at.toArray() };
    });
    assert.equal(jump.arrived, false);
    assert.deepEqual(jump.after, jump.before);
    assert(blocked >= 3);
    await page.waitForFunction(() => window.tileError);
    await page.unroute(trees);
    // Blocking the squares made the viewer try the whole map, as it should.
    if (!tiled) full.length = 0;
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    assert(await page.evaluate(() => window.tileError), "reconnecting must not perform a failed jump for the player");
    assert(await page.evaluate(() => { city.retryTiles(); return player.go(...destination); }));
    await page.waitForFunction(() => !window.tileError);
    await page.waitForFunction(() => Math.hypot(player.at.x - destination[0], player.at.z - destination[1]) < 200);
    const end = await settled("new neighborhood");
    for (const layer of tiled ? ["buildings", "scenery"] : ["buildings"]) {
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
