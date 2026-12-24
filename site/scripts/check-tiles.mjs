// Run against the running site: CHANNEL=chrome node site/scripts/check-tiles.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const site = process.env.SITE ?? "http://localhost:3517";
const place = "us/philadelphia", folder = `/places/${place}/`, address = new URL(place, site + "/").href;
const browser = await chromium.launch({ channel: process.env.CHANNEL, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "en-US", reducedMotion: "reduce" });
  page.setDefaultTimeout(40_000);
  const errors = [];
  let failedTile, tileFailures = 0, placeLoads = 0, sceneLoads = 0, failPlace = false;
  const isTile = (url) => new URL(url).pathname.startsWith(`${folder}squares/`) && !new URL(url).pathname.endsWith("/base.json");
  const unavailable = (route) => route.fulfill({ status: 503, body: "Temporary test failure" });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path === `${folder}scene.json`) sceneLoads++;
    if (path === `${folder}place.json`) placeLoads++;
  });
  await page.route((url) => isTile(url), (route) => {
    const url = route.request().url();
    failedTile ??= url;
    if (url !== failedTile || tileFailures >= 2) return route.continue();
    tileFailures++;
    return unavailable(route);
  });
  await page.route((url) => url.pathname === `${folder}place.json`, (route) => {
    if (!failPlace) return route.continue();
    failPlace = false;
    return unavailable(route);
  });

  const map = page.getByRole("application", { name: /^3D map of Philadelphia/ });
  const status = page.getByRole("status"), retry = page.getByRole("button", { name: "Retry", exact: true });
  await Promise.all([
    page.waitForResponse((r) => r.ok() && isTile(r.url()) && r.url() !== failedTile),
    page.goto(address),
  ]);
  await map.waitFor();
  await status.filter({ hasText: "Some map details could not be loaded." }).waitFor();
  assert.equal(tileFailures, 2);
  assert.equal(sceneLoads, 0, "opening Philadelphia should stream tiles without the full scene");
  const initialPlaceLoads = placeLoads;
  const originalMap = await map.elementHandle();
  await Promise.all([
    page.waitForResponse((r) => r.ok() && r.url() === failedTile),
    retry.click(),
  ]);
  await status.waitFor({ state: "detached" });
  assert.ok(await originalMap.evaluate((node) => node.isConnected), "tile retry should preserve the open map");
  assert.equal(placeLoads, initialPlaceLoads, "tile retry should not reopen the place");
  assert.equal(sceneLoads, 0, "tile retry should not request the full scene");

  await page.getByRole("button", { name: "Contribute to the map" }).click();
  await page.waitForURL((url) => url.pathname === "/contribute");
  await page.getByRole("button", { name: /Back to Philadelphia/ }).click();
  await page.waitForURL(address);
  await map.waitFor();

  failPlace = true;
  await page.reload();
  await status.filter({ hasText: "Philadelphia could not be loaded." }).waitFor();
  const failedPlaceLoads = placeLoads;
  await retry.click();
  await map.waitFor();
  await status.waitFor({ state: "detached" });
  assert.equal(placeLoads, failedPlaceLoads + 1, "whole-place retry should reopen the place");
  assert.deepEqual(errors, [], "the page should report no unhandled errors");
  await page.close();

  // A working base remains usable even when none of the first detail requests answer.
  const stalled = await browser.newPage();
  let pending = 0;
  await stalled.route((url) => isTile(url), () => { pending++; });
  await stalled.goto(site + "/places/index.json");
  await stalled.evaluate(async (place) => {
    document.body.innerHTML = '<div id="map" style="height:100vh"></div>';
    const { mountCity } = await import("/opencities.js");
    window.stopMap = mountCity("#map", { place, base: "/places", onReady: (view) => { window.opened = !!view.tileStatus(); } });
  }, place);
  await stalled.waitForFunction(() => window.opened, undefined, { timeout: 6000 });
  assert.equal(pending, 3);
  await stalled.evaluate(() => window.stopMap());
  assert.equal(await stalled.locator("canvas").count(), 0);
  console.log("Philadelphia streamed, recovered a failed tile in place, navigated, recovered a failed opening and opened through a stall.");
} finally {
  await browser.close();
}
