// Serve the output of node site/scripts/prepare.mjs --bay and point SITE at it.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const site = process.env.SITE ?? "http://127.0.0.1:3528/";
const sf = "us/san-francisco", bridge = "connector/bay-bridge", oak = "us/oakland";
const browser = await chromium.launch({channel: process.env.CHANNEL, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-precise-memory-info", "--js-flags=--expose-gc"]});
try {
  const page = await browser.newPage(process.env.DESKTOP ? {viewport:{width:1280,height:760}} : {viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true});
  const errors = [], paths = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", r => paths.push(new URL(r.url()).pathname));
  await page.addInitScript(() => {
    performance.setResourceTimingBufferSize(10000);
    const m = window.proof = {areas: [], peakViews: 0, peakBytes: 0, peakSquares: 0, exchanges: [], maxStep: 0, last: 0};
    window.addEventListener("crossing", () => {
      const s = window.crossing.snapshot();
      if (s.active && m.areas.at(-1) !== s.active) {
        m.areas.push(s.active);
        m.exchanges.push({id:s.active, meters:Math.round(s.meters), at:s.at});
      }
      m.peakViews = Math.max(m.peakViews, document.querySelectorAll("#map canvas[role=application]").length, s.resident.length + Number(!!s.pending));
      m.peakBytes = Math.max(m.peakBytes, s.views.reduce((n,v) => n + (v.tiles?.bytes ?? 0) + (v.scenery?.bytes ?? 0) + (v.terrain?.bytes ?? 0), 0));
      m.peakSquares = Math.max(m.peakSquares, s.views.reduce((n,v) => n + (v.tiles?.active.length ?? 0), 0));
      if (s.playing) m.maxStep = Math.max(m.maxStep, Math.abs(s.meters - m.last));
      m.last = s.meters;
    });
  });
  const state = () => page.evaluate(() => window.crossing.snapshot());
  async function sample(label) {
    // Give the camera a render turn to ask for its new detail before polling.
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    await page.waitForFunction(() => window.crossing?.snapshot().views.every(v => v.tiles && !v.tiles.pending.length && !v.scenery?.pending.length));
    const s = await state();
    const usage = await page.evaluate(() => {
      window.gc?.();
      const files = performance.getEntriesByType("resource").filter(e => e.name.includes("/places/"));
      return {heap:performance.memory?.usedJSHeapSize, mapBytes:files.reduce((n,e) => n+e.decodedBodySize,0)};
    });
    const rows = s.views.map(v => {
      assert.deepEqual(v.tiles.failed, []);
      assert.deepEqual(v.scenery?.failed ?? [], []);
      return {area:v.id,squares:v.tiles.active.length,trees:v.scenery?.active.filter(k=>k.startsWith("tree")).length,photos:v.scenery?.active.filter(k=>k.startsWith("photo")).length,terrain:v.terrain};
    });
    console.log(JSON.stringify({label, active:s.active, released:s.released, rows, ...usage}));
  }
  const ready = id => page.waitForFunction(id => window.crossing?.snapshot().active === id && !window.crossing.snapshot().waiting, id);
  await page.goto(site);
  await ready(sf);
  await sample("opening");
  assert.ok(!paths.some(p => p.includes(bridge) || p.includes(oak)), "other maps downloaded at startup");
  const total = (await state()).total;
  assert.ok(total > 10000);
  // Block the next map, then restore the network without reloading or pressing Retry.
  const context = page.context();
  await context.setOffline(true);
  await page.click("#play");
  await page.waitForFunction(() => window.crossing.snapshot().failed && window.crossing.snapshot().waiting, null, {timeout: 45000});
  const stuck = await state();
  assert.equal(stuck.active, sf);
  assert.equal(stuck.failed, bridge);
  assert.ok(stuck.meters > 0 && stuck.meters < total);
  await page.waitForTimeout(500);
  assert.equal((await state()).meters, stuck.meters);
  assert.ok(await page.locator("#map canvas[role=application]").first().isVisible());
  console.log(JSON.stringify({offlineAt:stuck.meters, held:stuck.active}));
  await context.setOffline(false);
  await ready(bridge);
  await page.waitForFunction(() => window.crossing.snapshot().meters >= window.crossing.snapshot().total - 1 && !window.crossing.snapshot().playing, null, {timeout:100000});
  await ready(oak);
  assert.ok(!(await state()).resident.includes(sf));
  await sample("arrival");
  const proof = await page.evaluate(() => window.proof);
  assert.deepEqual(proof.areas, [sf, bridge, oak]);
  assert.ok(proof.maxStep < 100, "movement jumped by 100 m or more");
  for (const [button,id] of [["bridge",bridge],["start",sf],["bridge",bridge],["end",oak]]) {
    await page.click("#"+button);
    await ready(id);
    await sample("revisit");
  }
  assert.ok((await state()).released >= 3);
  const result = await page.evaluate(() => window.proof);
  console.log(JSON.stringify(result));
  const {areas} = await (await context.request.get(new URL("region.json", site).href)).json();
  assert.ok(result.peakSquares > 0 && result.peakSquares < areas.reduce((n, a) => n + a.spots, 0));
  assert.ok(result.peakViews <= 2);
  for (const area of areas) {
    const seen = paths.filter(p => p.includes("/places/" + area.id + "/squares/"));
    assert.ok(seen.some(p => p.endsWith("/base.json")), area.name);
    assert.ok(seen.some(p => /[0-9]\.json$/.test(p)), area.name);
  }
  assert.ok(!paths.some(p => p.endsWith("/scene.json")), "whole-map fallback");
  assert.deepEqual(errors, []);
  console.log("Passed the crossing, interrupted load, return and second arrival.");
} finally { await browser.close(); }
