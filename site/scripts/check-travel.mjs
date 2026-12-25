// Drives, walks and flies over real bridges, from one city's map into the next, through the same switch visitors use.
// CHANNEL=chrome SITE=http://localhost:3517 node site/scripts/check-travel.mjs [folder for pictures]    ONLY=bay picks trips by name.
// Only this test knows the routes. It steers with the thumb stick, as a person would.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";

const site = process.env.SITE ?? "http://localhost:3517", out = process.argv[2];
const bay = JSON.parse(readFileSync(new URL("../../examples/bay/route.json", import.meta.url))).slice(112, 549);
// I-676, OpenStreetMap ways 62154291 and 45333094.
const delaware = [[39.954976, -75.1464078], [39.9528789, -75.1343604], [39.9510809, -75.1240876], [39.9506868, -75.1224804]];
// Check height over the water at fixed longitudes, even when the city approaches change.
const routes = [
  { name: "bay", areas: ["us/san-francisco", "connector/bay-bridge", "us/oakland"], path: bay, span: [-122.386, -122.332] },
  { name: "delaware", areas: ["us/philadelphia", "us/camden"], path: delaware, border: -75.1347, span: [-75.141, -75.129] },
];
const trips = routes.flatMap(({ name, areas, path, span, border }) => ["drive", "walk", "fly"].flatMap((mode) => [
  { name: name + " " + mode, areas, path, span, mode, border },
  { name: name + " " + mode + " back", areas: areas.toReversed(), path: path.toReversed(), span, mode, border },
])).concat([
  // The full Delaware return trip retraces the eastbound road. Also drive
  // the separate westbound carriageway across the Ben Franklin Bridge.
  { name: "delaware drive westbound", mode: "drive", areas: routes[1].areas.toReversed(), border: routes[1].border,
    path: [[39.952561, -75.131938], [39.952979, -75.134337], [39.953854, -75.139358]], span: routes[1].span },
  // The long return trip retraces the lower road. Drive the upper road too,
  // about five meters northwest of that line, through the same two maps.
  { name: "bay drive upper west", mode: "drive", upper: true, areas: routes[0].areas.slice(0, 2).reverse(),
    path: bay.slice(24, 41).reverse().map(([lat, lon]) => [lat + 0.000030, lon - 0.000045]), span: routes[0].span },
]).filter((t) => t.name.includes(process.env.ONLY ?? ""));
assert.ok(trips.length, "No trips matched ONLY");
const browser = await chromium.launch({ channel: process.env.CHANNEL, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=metal", "--mute-audio"] });

async function cross({ name, areas: expected, path, span, mode, border, upper }) {
  const from = expected[0];
  const page = await browser.newPage({ viewport: { width: 900, height: 560 } }), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (/THREE.WebGLProgram|WebGL: INVALID/.test(m.text())) errors.push(m.text()); });
  await page.goto(`${site}/places/index.json`);
  await page.evaluate(async ({ from, path, span, mode, upper }) => {
    document.body.innerHTML = '<main style="position:fixed;inset:0"><div id="first" style="position:absolute;inset:0"></div></main>';
    const { mountCity, regions } = await import("/opencities.js");
    const areas = await (await fetch("/places/regions.json")).json(), [a, b] = path, METERS = 111320, wide = METERS * Math.cos(a[0] * Math.PI / 180);
    const facing = Math.atan2((b[1] - a[1]) * wide, (b[0] - a[0]) * METERS) * 180 / Math.PI, node = document.querySelector("#first");
    let remove;
    const view = await new Promise((onReady, onError) => { remove = mountCity(node, { place: from, base: "/places", camera: { at: a, distance: 280, rise: 0.48, facing }, onReady, onError }); });
    const walker = await view.explore("/avatars", "a", a, facing);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (mode === "drive") await walker.use("coupe", "blue", "/drive/car.bin");
    if (upper) {
      const start = view.pass();
      if (start.deck?.of !== 2) throw new Error("Expected both bridge decks at the start");
      // Choose the starting road only. Drive through the switch with the stick.
      view.take({ ...start, deck: { level: 1, of: 2 } });
    }
    if (mode === "fly") {
      await walker.use("jetpack", "blue", "");
      walker.hover();
      for (let i = 0; i < 6; i++) walker.jump();
    }
    const trip = window.trip = { crossed: [from], progress: 0, low: Infinity, jump: 0, rise: 0, shift: 0, blended: false, transfers: [], keptMode: true, off: 0, gaps: [], frames: 0 };
    let now = { view, walker, node };
    const roam = regions({ areas, first: { id: from, node, view, walker, remove }, holder: document.querySelector("main"), base: "/places", folder: "/avatars", avatar: "a", car: "/drive/car.bin",
      onCross: (r, shown) => {
        const before = now.view.pass(), after = shown.view.pass();
        // A hidden canvas can still be fading in when the outer layer is already opaque.
        const canvas = shown.node.querySelector("canvas");
        trip.blended ||= !canvas || [shown.node, canvas].some((el) => getComputedStyle(el).opacity !== "1"
          || el.getAnimations().some((a) => a.effect.getKeyframes().some((frame) => "opacity" in frame)))
          || (now.node.isConnected && getComputedStyle(now.node).opacity !== "0");
        trip.shift = Math.max(trip.shift, Math.abs(after.y - before.y));
        trip.transfers.push({ at: trip.progress, deck: before.deck, next: after.deck, speed: before.ahead, change: after.ahead - before.ahead });
        trip.keptMode &&= mode === "fly" ? after.way === "jetpack" && after.pack : after.way === (mode === "drive" ? "coupe" : "walk");
        now = shown;
        trip.crossed.push(r.id);
        trip.where = after.at;
      } });
    // The route in meters from where it starts, so both maps are measured the same way.
    const flat = ([y, x]) => [(x - a[1]) * wide, (a[0] - y) * METERS], line = path.map(flat), far = [0];
    for (let i = 1; i < line.length; i++) far.push(far[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
    const total = trip.total = far.at(-1);
    const at = (d) => { let i = 1; while (i < line.length - 1 && far[i] < d) i++; return line[i - 1].map((v, j) => v + (line[i][j] - v) * (d - far[i - 1]) / (far[i] - far[i - 1])); };
    const wrap = (v) => Math.atan2(Math.sin(v), Math.cos(v));
    const steps = trip.steps = [];
    let last = null, before = performance.now();
    const tick = () => {
      const { at: spot, y, turn, ahead } = now.view.pass(), [x, z] = flat(spot), time = performance.now(), who = now.walker;
      trip.gaps.push(time - before); before = time; trip.frames++;
      const apart = (d) => { const [u, v] = at(d); return Math.hypot(u - x, v - z); };
      while (trip.progress < total && apart(trip.progress + 1) < apart(trip.progress)) trip.progress++;
      if (last) {
        const step = Math.hypot(x - last[0], z - last[1]);
        if (mode !== "fly") steps.push([trip.progress, step, Math.abs(y - last[2]), apart(trip.progress)]);
        trip.jump = Math.max(trip.jump, step);
        trip.rise = Math.max(trip.rise, Math.abs(y - last[2]));
      }
      last = [x, z, y];
      const p = trip.progress;
      trip.y = y; trip.at = spot; trip.off = Math.max(trip.off, apart(p));
      if (spot[1] >= span[0] && spot[1] <= span[1]) trip.low = Math.min(trip.low, y);
      if (p > total - 8 || apart(p) > 35) { who.push(0, 0); trip.done = true; trip.maps = roam.status(); return; }
      // Follow the center between traffic lanes. Look farther ahead as the car speeds up.
      const speed = Math.max(0, ahead), look = mode === "drive" ? 16 + speed * 0.42 : 19;
      const [tx, tz] = at(p + look), want = Math.atan2(x - tx, z - tz);
      if (mode === "drive") {
        // Pure pursuit using the wheelbase, steering range and speed response in drive.step.
        const bend = 2 * Math.sin(turn - Math.PI - want) / look;
        const steer = Math.atan(2.76 * bend) * (1 + speed * 0.05) / 0.5;
        who.push(Math.max(-1, Math.min(1, steer)), speed < 47 ? 0.85 : 0);
      } else { who.look(wrap(who.facing() - want) / 0.005, 0); who.push(0, 1); }
      requestAnimationFrame(tick);
    };
    tick();
  }, { from, path, span, mode, upper });
  let far = -1, since = Date.now(), shots = 0;
  for (;;) {
    const s = await page.evaluate(() => { const { gaps, steps, ...rest } = window.trip; return rest; });
    assert.deepEqual(errors, []);
    if (s.progress > far) { far = s.progress; since = Date.now(); }
    if (out && s.progress / s.total >= shots * 0.125) await page.screenshot({ path: `${out}/${name.replaceAll(" ", "-")}-${shots++}.jpg`, quality: 80, type: "jpeg" });
    if (s.done || Date.now() - since > 12000) {
      const longest = await page.evaluate(() => Math.round(Math.max(...window.trip.gaps.slice(5)))), told = `${Math.round(s.progress)} of ${Math.round(s.total)} m, ${s.crossed.join(" > ")}, longest frame ${longest} ms, largest step ${s.jump.toFixed(1)} m, up or down ${s.rise.toFixed(1)} m (${s.shift.toFixed(6)} m between maps), off the route ${s.off.toFixed(1)} m, lowest ${s.low.toFixed(1)} m`;
      if (out) await page.screenshot({ path: `${out}/${name.replaceAll(" ", "-")}-end.jpg`, quality: 80, type: "jpeg" });
      const steps = await page.evaluate(() => window.trip.steps.filter(([p]) => window.trip.transfers.some(({ at }) => Math.abs(p - at) <= 6)));
      await page.close();
      assert.ok(s.progress > s.total - 9, `stopped at ${s.at}: ${told}`);
      assert.deepEqual(s.crossed, expected, told);
      assert.ok(!s.blended, `maps blended at a crossing: ${told}`);
      assert.ok(s.keptMode && !s.maps.failed, told);
      assert.ok(s.jump < 15 && s.rise < (mode === "fly" ? 10 : 3) && s.shift < 2 && s.off < 20, told);
      if (mode === "drive" || (mode === "walk" && border)) {
        assert.equal(s.shift, 0, told);
        for (const { deck, next, speed, change } of s.transfers) {
          assert.ok(deck, told);
          if (mode === "drive") assert.ok(speed > 15 && Math.abs(change) < 1e-6, told);
          assert.deepEqual(next, deck, told);
          if (upper) assert.equal(deck.level, 1, told);
        }
        // The two Delaware carriageways are only 11 m apart. Check the
        // approach and exit too, so a return drive can't pass on the wrong road.
        if (border) assert.ok(steps.every(([, , , off]) => off < 5), told);
        // Catch a jump deferred to the next frame. These roads slope less than 8%.
        assert.ok(steps.length && steps.every(([, run, rise]) => rise <= run * 0.08 + 0.001), told);
      }
      // The city changes at the real border, in the middle of the river.
      if (border) assert.ok(Math.abs(s.where[1] - border) * 85_000 < 250, `the city changed at ${s.where}: ${told}`);
      assert.ok(Number.isFinite(s.low) && s.low > (mode === "fly" ? 100 : 10), `they left the bridge: ${told}`);
      return told;
    }
    await page.waitForTimeout(250);
  }
}
try {
  // Each trip can have two WebGL contexts alive. Keep one bridge at a time.
  for (const route of routes) {
    const group = trips.filter((trip) => trip.name.startsWith(route.name + " "));
    const results = await Promise.allSettled(group.map(cross));
    results.forEach((r, i) => console.log(r.status === "fulfilled" ? "✓" : "✗", `${group[i].name}:`, r.status === "fulfilled" ? r.value : r.reason.message));
    if (results.some((r) => r.status === "rejected")) process.exitCode = 1;
  }
} finally { await browser.close(); }
