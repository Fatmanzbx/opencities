// Drives and walks over real bridges, from one city's map into the next, through the same switch visitors use.
// CHANNEL=chrome SITE=http://localhost:3517 node site/scripts/check-travel.mjs [folder for pictures]    ONLY=bay picks trips by name.
// Only this test knows the routes. It steers with the thumb stick, as a person would.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";

const site = process.env.SITE ?? "http://localhost:3517", out = process.argv[2];
const bay = JSON.parse(readFileSync(new URL("../../examples/bay/route.json", import.meta.url))).slice(124, 451);
// I-676, OpenStreetMap ways 62154291 and 45333094.
const delaware = [[39.954976, -75.1464078], [39.9528789, -75.1343604], [39.9510809, -75.1240876], [39.9506868, -75.1224804]];
const trips = [
  // It ends on an Oakland street, a little before that map takes over.
  { name: "bay drive", from: "us/san-francisco", to: "connector/bay-bridge", path: bay, mode: "drive" },
  { name: "bay drive back", from: "us/oakland", to: "us/san-francisco", path: bay.toReversed(), mode: "drive" },
  { name: "delaware drive", from: "us/philadelphia", to: "us/camden", path: delaware, mode: "drive", border: -75.1347 },
  { name: "delaware walk back", from: "us/camden", to: "us/philadelphia", path: delaware.toReversed(), mode: "walk", border: -75.1347 },
].filter((t) => t.name.includes(process.env.ONLY ?? ""));
const browser = await chromium.launch({ channel: process.env.CHANNEL, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=metal", "--mute-audio"] });

async function cross({ name, from, to, path, mode, border }) {
  const page = await browser.newPage({ viewport: { width: 900, height: 560 } }), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (/THREE.WebGLProgram|WebGL: INVALID/.test(m.text())) errors.push(m.text()); });
  await page.goto(`${site}/places/index.json`);
  await page.evaluate(async ({ from, to, path, mode }) => {
    document.body.innerHTML = '<main style="position:fixed;inset:0"><div id="first" style="position:absolute;inset:0"></div></main>';
    const { mountCity, regions } = await import("/opencities.js");
    const areas = await (await fetch("/places/regions.json")).json(), [a, b] = path, METERS = 111320, wide = METERS * Math.cos(a[0] * Math.PI / 180);
    const facing = Math.atan2((b[1] - a[1]) * wide, (b[0] - a[0]) * METERS) * 180 / Math.PI, node = document.querySelector("#first");
    let remove;
    const view = await new Promise((onReady, onError) => { remove = mountCity(node, { place: from, base: "/places", camera: { at: a, distance: 280, rise: 0.48, facing }, onReady, onError }); });
    const walker = await view.explore("/avatars", "a", a, facing);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (mode === "drive") await walker.use("coupe", "blue", "/drive/car.bin");
    const trip = window.trip = { crossed: [from], progress: 0, low: Infinity, jump: 0, rise: 0, /** Two maps can hold the same road at slightly different heights. */ shift: 0, off: 0, gaps: [], frames: 0 };
    let now = { view, walker }, switched = false;
    const roam = regions({ areas, first: { id: from, node, view, walker, remove }, holder: document.querySelector("main"), base: "/places", folder: "/avatars", avatar: "a", car: "/drive/car.bin",
      onCross: (r, shown) => { now = shown; switched = true; trip.crossed.push(r.id); trip.where = now.view.pass()?.at; } });
    // The route in meters from where it starts, so both maps are measured the same way.
    const flat = ([y, x]) => [(x - a[1]) * wide, (a[0] - y) * METERS], line = path.map(flat), far = [0];
    for (let i = 1; i < line.length; i++) far.push(far[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
    const total = trip.total = far.at(-1);
    const at = (d) => { let i = 1; while (i < line.length - 1 && far[i] < d) i++; return line[i - 1].map((v, j) => v + (line[i][j] - v) * (d - far[i - 1]) / (far[i] - far[i - 1])); };
    const wrap = (v) => Math.atan2(Math.sin(v), Math.cos(v));
    let last = null, way = walker.facing(), before = performance.now();
    const tick = () => {
      const { at: spot, y } = now.view.pass(), [x, z] = flat(spot), time = performance.now(), who = now.walker;
      trip.gaps.push(time - before); before = time; trip.frames++;
      const apart = (d) => { const [u, v] = at(d); return Math.hypot(u - x, v - z); };
      if (last) {
        const step = Math.hypot(x - last[0], z - last[1]);
        if (step > 0.02) way = Math.atan2(last[0] - x, last[1] - z);
        trip.jump = Math.max(trip.jump, step); if (switched) trip.shift = Math.max(trip.shift, Math.abs(y - last[2])); else trip.rise = Math.max(trip.rise, Math.abs(y - last[2]));
      }
      last = [x, z, y]; switched = false;
      while (trip.progress < total && apart(trip.progress + 1) < apart(trip.progress)) trip.progress++;
      const p = trip.progress;
      trip.y = y; trip.at = spot; trip.off = Math.max(trip.off, apart(p));
      if (p > total * 0.3 && p < total * 0.75) trip.low = Math.min(trip.low, y);
      if (p > total - 8 || apart(p) > 35) { who.push(0, 0); trip.done = true; trip.maps = roam.status(); return; }
      const [tx, tz] = at(p + (mode === "drive" ? 47 : 19)), want = Math.atan2(x - tx, z - tz);
      if (mode === "drive") who.push(Math.max(-1, Math.min(1, wrap(way - want) * 0.48)), 0.85);
      else { who.look(wrap(who.facing() - want) / 0.005, 0); who.push(0, 1); }
      requestAnimationFrame(tick);
    };
    tick();
  }, { from, to, path, mode });
  let far = -1, since = Date.now(), shots = 0;
  for (;;) {
    const s = await page.evaluate(() => { const { gaps, ...rest } = window.trip; return rest; });
    assert.deepEqual(errors, []);
    if (s.progress > far) { far = s.progress; since = Date.now(); }
    if (out && s.progress / s.total >= shots * 0.125) await page.screenshot({ path: `${out}/${name.replaceAll(" ", "-")}-${shots++}.jpg`, quality: 80, type: "jpeg" });
    if (s.done || Date.now() - since > 12000) {
      const longest = await page.evaluate(() => Math.round(Math.max(...window.trip.gaps.slice(5)))), told = `${Math.round(s.progress)} of ${Math.round(s.total)} m, ${s.crossed.join(" > ")}, longest frame ${longest} ms, largest step ${s.jump.toFixed(1)} m, up or down ${s.rise.toFixed(1)} m (${s.shift.toFixed(1)} m between maps), off the route ${s.off.toFixed(1)} m, lowest ${s.low.toFixed(1)} m`;
      if (out) await page.screenshot({ path: `${out}/${name.replaceAll(" ", "-")}-end.jpg`, quality: 80, type: "jpeg" });
      await page.close();
      assert.ok(s.progress > s.total - 9, `stopped at ${s.at}: ${told}`);
      assert.equal(s.crossed.at(-1), to, told);
      assert.ok(s.jump < 15 && s.rise < 3 && s.shift < 8 && s.off < 20, told);
      // The city changes at the real border, in the middle of the river.
      if (border) assert.ok(Math.abs(s.where[1] - border) * 85_000 < 250, `the city changed at ${s.where}: ${told}`);
      assert.ok(s.low > 10, `they left the bridge: ${told}`);
      return told;
    }
    await page.waitForTimeout(250);
  }
}
try {
  const done = await Promise.allSettled(trips.map(cross));
  done.forEach((r, i) => console.log(r.status === "fulfilled" ? "✓" : "✗", `${trips[i].name}:`, r.status === "fulfilled" ? r.value : r.reason.message));
  if (done.some((r) => r.status === "rejected")) process.exitCode = 1;
} finally { await browser.close(); }
