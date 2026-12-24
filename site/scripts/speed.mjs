// Measures how quickly places open and how much memory they take, with the site running.
//   node site/scripts/speed.mjs fr/paris gb/london      as a phone with a slow processor
//   SLOW=1 node site/scripts/speed.mjs fr/paris         and on a phone connection, 9 megabits a second
//   DESKTOP=1 node site/scripts/speed.mjs fr/paris      as this computer
// One page at a time, so the numbers are fair. Compare two versions on the same computer, never two computers.
import { chromium } from "playwright-core";

/** What a place may take, as a phone sees it. Times depend on the computer, so these allow for one a little slower than ours. */
const MOST = { "opens ms": 2000, "longest freeze ms": 200, "shapes MB": 250, "page MB": 150, "data to open MB": 2.5 };
const site = process.env.SITE ?? "http://localhost:3517", desktop = Boolean(process.env.DESKTOP), rows = [];
const browser = await chromium.launch({ channel: process.env.CHANNEL, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-precise-memory-info", "--js-flags=--expose-gc"] });
for (const place of process.argv.slice(2)) {
  const context = await browser.newContext(desktop ? { viewport: { width: 1200, height: 750 } } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await context.newPage(), wire = await context.newCDPSession(page), names = new Map();
  let bytes = 0;
  page.on("pageerror", (e) => console.log(place, e.message));
  await wire.send("Network.enable");
  wire.on("Network.responseReceived", (e) => names.set(e.requestId, e.response.url));
  wire.on("Network.loadingFinished", (e) => { if (/\/places\/.*\.json/.test(names.get(e.requestId) ?? "") && !names.get(e.requestId).endsWith("index.json")) bytes += e.encodedDataLength; });
  await page.addInitScript(() => {
    const m = (window.measured = { buffers: 0, triangles: 0, draws: 0, tasks: [] }), GL = WebGL2RenderingContext.prototype, sizes = new WeakMap(), bound = {};
    new PerformanceObserver((l) => l.getEntries().forEach((e) => m.tasks.push([e.startTime, e.duration]))).observe({ type: "longtask", buffered: true });
    const over = (name, before) => { const old = GL[name]; GL[name] = function (...a) { before(...a); return old.apply(this, a); }; };
    over("bindBuffer", (target, b) => { bound[target] = b; });
    over("bufferData", (target, d) => { const b = bound[target], n = d?.byteLength ?? d ?? 0; m.buffers += n - (sizes.get(b) ?? 0); if (b) sizes.set(b, n); });
    over("deleteBuffer", (b) => { m.buffers -= sizes.get(b) ?? 0; sizes.delete(b); });
    for (const [name, at, many] of [["drawElements", 1], ["drawArrays", 2], ["drawElementsInstanced", 1, 4], ["drawArraysInstanced", 2, 3]]) over(name, (...a) => { m.draws++; m.triangles += (a[at] * (many ? a[many] : 1)) / 3; });
  });
  await page.goto(`${site}/places/index.json`);
  if (process.env.SLOW) await wire.send("Network.emulateNetworkConditions", { offline: false, latency: 85, downloadThroughput: 9e6 / 8, uploadThroughput: 1.5e6 / 8 });
  if (!desktop) await wire.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.evaluate(async (place) => {
    document.body.innerHTML = '<div id="city" style="position:fixed;inset:0"></div>';
    const { mountCity } = await import("/opencities.js"), m = window.measured;
    m.from = performance.now();
    await new Promise((done, fail) => mountCity("#city", { place, base: "/places", onReady: (c) => { m.city = c; done(); }, onError: fail }));
    m.ready = performance.now() - m.from;
  }, place);
  const opening = bytes;
  const r = await page.evaluate(async () => {
    const m = window.measured, wait = (ms) => new Promise((r) => setTimeout(r, ms));
    await m.city.complete?.();
    const whole = performance.now() - m.from;
    await wait(3500);
    const longest = Math.max(0, ...m.tasks.filter(([at]) => at >= m.from).map(([, long]) => long));
    gc();
    const heap = performance.memory.usedJSHeapSize;
    // A full turn, so a view that happens to be empty doesn't flatter the result.
    m.triangles = m.draws = 0;
    let frames = 0;
    for (let i = 0; i < 8; i++) { m.city.turn(); const t = performance.now(); while (performance.now() - t < 600) { await new Promise(requestAnimationFrame); frames++; } }
    return { ready: m.ready, whole, longest, heap, buffers: m.buffers, triangles: m.triangles / frames, draws: m.draws / frames };
  });
  const mb = (n) => Math.round(n / 1e6);
  rows.push({ place, "opens ms": Math.round(r.ready), "all in ms": Math.round(r.whole), "longest freeze ms": Math.round(r.longest), "shapes MB": mb(r.buffers), "page MB": mb(r.heap), "data to open MB": +(opening / 1e6).toFixed(2), "M triangles": +(r.triangles / 1e6).toFixed(2), draws: Math.round(r.draws) });
  await context.close();
}
await browser.close();
console.table(rows);
if (!desktop && !process.env.SLOW) for (const r of rows) {
  const over = Object.entries(MOST).filter(([k, most]) => r[k] > most);
  console.log(over.length ? `✗ ${r.place} is over the limit: ${over.map(([k, most]) => `${k} ${r[k]}, at most ${most}`).join("; ")}` : `✓ ${r.place} is within every limit`);
  if (over.length) process.exitCode = 1;
}
