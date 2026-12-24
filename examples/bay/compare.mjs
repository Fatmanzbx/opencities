// Compare the two loading policies with the same engine, camera and server.
// Use a compressing HTTP server if comparing compressed bytes.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const site = process.env.SITE ?? "http://127.0.0.1:3528/";
const browser = await chromium.launch({ channel: process.env.CHANNEL, args: [
  "--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-precise-memory-info", "--js-flags=--expose-gc",
] });
try {
  for (const policy of ["nearby", "eager"]) {
    const page = await browser.newPage({ viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(new URL("region.json", site).href);
    const result = await page.evaluate(async policy => {
      const { mountCity } = await import("./opencities.js");
      const { areas, route } = await (await fetch("./region.json")).json();
      document.body.innerHTML = "";
      performance.setResourceTimingBufferSize(10000);
      performance.clearResourceTimings();
      const views = [], start = performance.now(), all = policy === "eager";
      await Promise.all((all ? areas : areas.slice(0,1)).map(async (area,i) => {
        const node = document.createElement("div");
        node.style.cssText = "position:absolute;inset:0;opacity:" + (i ? 0 : 1);
        document.body.append(node);
        const city = await new Promise((resolve,reject) => mountCity(node, {
          place: area.id, base: "./places", camera: {at: i ? area.center : route[0], height:38, facing:45, rise:0.55, distance:850},
          streamBuildings: !all, requireSquares: !all, onReady: resolve, onError: reject,
        }));
        views.push(city);
        if (all) await city.complete();
      }));
      const ready = performance.now() - start;
      await new Promise(done => setTimeout(done, 3500));
      window.gc?.();
      const files = performance.getEntriesByType("resource").filter(e => e.name.includes("/places/"));
      return {
        policy, readyMs: Math.round(ready), heap: performance.memory?.usedJSHeapSize,
        decoded: files.reduce((n,e) => n + e.decodedBodySize, 0),
        encoded: files.reduce((n,e) => n + e.encodedBodySize, 0),
        files: files.length, scenes: files.filter(e => e.name.endsWith("/scene.json")).length,
        streamedSquares: all ? null : views[0].tileStatus().active.length,
        availableSquares: areas.reduce((n,a) => n + a.spots, 0),
      };
    }, policy);
    assert.equal(result.scenes, policy === "eager" ? 3 : 0);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify(result));
    await page.close();
  }
} finally { await browser.close(); }
