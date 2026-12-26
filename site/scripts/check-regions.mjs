// Roams between San Francisco and Oakland on the running site, the way a visitor does: with the keyboard, or on a phone in the car.
// CHANNEL=chrome SITE=http://localhost:3517 node site/scripts/check-regions.mjs [folder for pictures]
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const site = process.env.SITE ?? "http://localhost:3517", out = process.argv[2];
const browser = await chromium.launch({ channel: process.env.CHANNEL, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });

/** Opens Roam at a spot, looking in a direction. */
async function begin(place, at, facing, { phone, car, block, ground, regionList } = {}) {
  const context = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1200, height: 750 } });
  const page = await context.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(`**/places/${place}/place.json`, async (route) => { const r = await route.fetch(), p = await r.json(); p.walk = { at, facing }; await route.fulfill({ response: r, json: p }); });
  const gate = { shut: Boolean(block) };
  if (block) await page.route(`**/places/${block}/**`, (route) => (gate.shut ? route.abort() : route.continue()));
  if (regionList) await page.route("**/places/regions.json", regionList);
  await page.goto(`${site}/${place.split("/").at(-1)}`);
  await page.getByRole("button", { name: /Roam/ }).first().click();
  await page.getByRole("button", { name: /Start/ }).last().click();
  await page.getByRole("application").last().waitFor();
  await page.waitForTimeout(1500);
  if (car) {
    await page.keyboard.press("KeyF");
    await page.getByRole("button", { name: /Car|coupe/i }).first().click();
    await page.waitForTimeout(2500);
    await page.keyboard.press("KeyF");
  }
  // A key pressed while the page is busy can be missed, so this makes sure they are up in the air.
  const hovering = () => page.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => /^Hover/.test(x.textContent)); return /f3c56b/.test(b?.className ?? ""); });
  if (!ground) {
    for (let tries = 0; tries < 4 && !await hovering(); tries++) {
      await page.keyboard.press("KeyH");
      for (let i = 0; i < 3; i++) { await page.waitForTimeout(250); await page.keyboard.press("Space"); }
      await page.waitForTimeout(1200);
    }
    assert.ok(await hovering(), "nobody took off");
  }
  await page.evaluate(() => { window.gaps = []; let t = performance.now(); const f = () => { const n = performance.now(); gaps.push(n - t); t = n; requestAnimationFrame(f); }; f(); });
  const look = () => page.evaluate(() => {
    const hover = [...document.querySelectorAll("button")].find((b) => /^Hover/.test(b.textContent)), r = hover?.getBoundingClientRect();
    return { path: location.pathname, said: [...document.querySelectorAll("p[role=status]")].map((p) => p.textContent).join("|"), maps: document.querySelectorAll("canvas[role=application]").length, history: history.length, buttons: Boolean(r && hover.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) };
  });
  /** Waits until something is true, and checks what must always be true. */
  const until = async (what, ok, seconds) => {
    for (const end = Date.now() + seconds * 1000; Date.now() < end; await page.waitForTimeout(50)) {
      const now = await look();
      assert.ok(now.maps <= 2, "more than two maps are open");
      assert.ok(!/Loading/.test(now.said), `a loading message shows (${what}): ${now.said}`);
      assert.ok(now.buttons, `the buttons are covered (${what})`);
      if (ok(now)) return now;
    }
    await picture("timed-out");
    throw new Error(`Timed out: ${what}, ${JSON.stringify(await look())}`);
  };
  const picture = (name) => (out ? page.screenshot({ path: `${out}/${name}.png` }) : null);
  const end = async () => {
    const g = (await page.evaluate(() => window.gaps)).sort((a, b) => a - b);
    assert.deepEqual(errors, []);
    await context.close();
    return `middle frame ${g[g.length >> 1].toFixed(0)} ms, longest ${Math.round(g.at(-1))} ms`;
  };
  return { page, look, until, picture, end, gate };
}
/** Opens a city exactly as a visitor finds it, on the usual starting street. */
async function arrive(place, phone) {
  const context = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1200, height: 750 } });
  const page = await context.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${site}/${place.split("/").at(-1)}`);
  await page.getByRole("button", { name: /Roam/ }).first().click();
  await page.getByRole("button", { name: /Start/ }).last().click();
  await page.getByRole("application").last().waitFor();
  await page.waitForTimeout(1500);
  const map = page.locator("section canvas").last();
  const larger = async () => { await page.getByRole("button", { name: /larger|bigger/i }).first().click(); await page.waitForTimeout(900); };
  /** The middle of the blue label that names the next city: the longest blue line on the map. */
  const label = async () => {
    const at = await map.evaluate((c) => {
      const { width: w, height: h } = c, d = c.getContext("2d").getImageData(0, 0, w, h).data, blue = (x, y) => { const i = (y * w + x) * 4; return Math.abs(d[i] - 11) < 6 && Math.abs(d[i + 1] - 92) < 6 && Math.abs(d[i + 2] - 173) < 6; };
      let best = { long: 0 };
      for (let y = 0; y < h; y++) for (let x = 0, run = 0; x <= w; x++) { if (x < w && blue(x, y)) run++; else { if (run > best.long) best = { long: run, x: x - run / 2, y }; run = 0; } }
      return best.long > 30 ? [best.x / w, best.y / h] : null;
    });
    assert.ok(at, "the map doesn't point to the next city");
    return at;
  };
  const click = async ([x, y]) => { const b = await map.boundingBox(); await page.mouse.click(b.x + b.width * x, b.y + b.height * y); };
  const there = async (to, seconds = 20) => {
    const from = Date.now();
    await page.waitForFunction((to) => location.pathname === `/${to.split("/").at(-1)}`, to, { timeout: seconds * 1000, polling: 50 });
    const took = Date.now() - from;
    await page.waitForTimeout(1500);
    assert.equal(await page.locator("section canvas").count(), 1);
    assert.ok(!/Getting|Loading/i.test((await page.locator("p[role=status]").allInnerTexts()).join()), "a loading message stayed");
    return `${took} ms to get there`;
  };
  const end = async (name) => { if (out) await page.screenshot({ path: `${out}/${name}.png` }); assert.deepEqual(errors, []); await context.close(); };
  return { page, larger, label, click, there, end };
}
/** Drags the ordinary map, without anybody roaming, until the next city is the one in the address. */
const slide = (from, to, facing, most = 14) => async () => {
  const context = await browser.newContext({ viewport: { width: 1200, height: 750 } }), page = await context.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { view } = await (await fetch(`${site}/places/${from}/place.json`)).json();
  await page.goto(`${site}/${from.split("/").at(-1)}`);
  await page.getByRole("button", { name: /Roam/ }).first().waitFor();
  await page.waitForTimeout(3500);
  await page.evaluate(() => { window.gaps = []; let t = performance.now(); const f = () => { const n = performance.now(); gaps.push(n - t); t = n; requestAnimationFrame(f); }; f(); });
  const drag = async (dx, dy) => { await page.mouse.move(800, 380); await page.mouse.down(); await page.mouse.move(800 + dx, 380 + dy, { steps: 10 }); await page.mouse.up(); };
  let turn = (((facing - (view?.facing ?? 0)) % 360) + 540) % 360 - 180;
  await page.keyboard.down("Shift");
  for (; Math.abs(turn) > 1; turn -= Math.max(-100, Math.min(100, turn))) await drag((Math.max(-100, Math.min(100, turn)) * Math.PI) / 180 / 0.006, 0);
  await page.keyboard.up("Shift");
  await page.mouse.move(800, 380);
  await page.mouse.wheel(0, 250);
  let moves = 0;
  for (; moves < most && !page.url().endsWith(`/${to.split("/").at(-1)}`); moves++) { await drag(0, 240); await page.waitForTimeout(1100); if (out && moves % 4 === 2) await page.screenshot({ path: `${out}/way-${to.split("/")[1]}-${moves}.png` }); }
  if (out) await page.screenshot({ path: `${out}/arrive-${to.split("/")[1]}.png` });
  await page.waitForTimeout(2500);
  if (out) await page.screenshot({ path: `${out}/slide-${to.split("/")[1]}.png` });
  assert.ok(page.url().endsWith(`/${to.split("/").at(-1)}`), `still in ${page.url()} after ${moves} drags`);
  assert.equal(await page.locator("canvas[role=application]").count(), 1);
  assert.deepEqual(errors, []);
  const g = await page.evaluate(() => Math.round(Math.max(...window.gaps)));
  await context.close();
  return `${moves} drags, longest frame ${g} ms`;
};
/** Picks the label of the next city on the large map, and then the label of the first one to come back. */
const pick = (a, b, phone) => async () => {
  const t = await arrive(a, phone);
  await t.larger();
  await t.click(await t.label());
  const first = await t.there(b);
  await t.larger();
  await t.click(await t.label());
  const back = await t.there(a);
  await t.end(`pick-${b.split("/")[1]}`);
  return `${first}, and back: ${back}`;
};
const PHILADELPHIA = [39.954976, -75.1464078], EAST = 102.994616;
// On foot the trip to the river border can take almost 40 seconds.
const WALK_TO_CAMDEN = 60;
const BRIDGE = /Bay Bridge/, trips = {
  "drag the map from Philadelphia to Camden": slide("us/philadelphia", "us/camden", 95),
  "drag the map from Camden to Philadelphia": slide("us/camden", "us/philadelphia", 280),
  "drag the map from San Francisco to Oakland": slide("us/san-francisco", "us/oakland", 82, 30),
  "pick Camden on Philadelphia's map, and come back": pick("us/philadelphia", "us/camden"),
  "pick Oakland on San Francisco's map on a phone, and come back": pick("us/san-francisco", "us/oakland", true),
  async "pick a spot past the edge of Philadelphia's map"() {
    const t = await arrive("us/philadelphia");
    await t.larger();
    // Just under the label of Camden, where Philadelphia's own map is empty.
    const [x, y] = await t.label();
    await t.click([x, y + 0.1]);
    const took = await t.there("us/camden");
    await t.end("past-the-edge");
    return took;
  },
  async "fly from Philadelphia's usual start to Camden"() {
    const t = await arrive("us/philadelphia"), { walk } = await (await fetch(`${site}/places/us/philadelphia/place.json`)).json();
    await t.page.keyboard.press("KeyH");
    for (let i = 0; i < 4; i++) { await t.page.waitForTimeout(300); await t.page.keyboard.press("Space"); }
    // Turns to face the river.
    const dx = ((walk.facing - 93) * Math.PI) / 180 / 0.005;
    await t.page.mouse.move(700, 300); await t.page.mouse.down(); await t.page.mouse.move(700 - dx, 300, { steps: 10 }); await t.page.mouse.up();
    await t.page.keyboard.down("KeyW");
    const took = await t.there("us/camden", 40);
    await t.end("flown");
    return took;
  },
  async "fly from San Francisco to Oakland"() {
    const t = await begin("us/san-francisco", [37.7985, -122.3975], 82), { history } = await t.look();
    await t.page.keyboard.down("KeyW");
    await t.until("over the bay", (n) => BRIDGE.test(n.said), 40);
    const there = await t.until("in Oakland", (n) => n.path.endsWith("/us/oakland") && !n.said, 80);
    await t.picture("arrived");
    assert.equal(there.history, history, "crossing added a page to go back to");
    await t.page.keyboard.up("KeyW");
    await t.page.keyboard.press("Escape");
    await t.page.getByRole("button", { name: /Roam around Oakland/ }).waitFor({ timeout: 8000 });
    return t.end();
  },
  async "hover back in the car, on a phone"() {
    const t = await begin("us/oakland", [37.7985, -122.29], 268, { phone: true, car: true });
    await t.page.keyboard.down("KeyW");
    await t.until("over the bay", (n) => BRIDGE.test(n.said), 40);
    await t.picture("car");
    await t.until("in San Francisco", (n) => n.path.endsWith("/us/san-francisco") && !n.said, 90);
    assert.ok(await t.page.getByRole("button", { name: /Car/ }).first().isVisible());
    await t.picture("car-arrived");
    return t.end();
  },
  async "wait at the edge while the next map can't load"() {
    const t = await begin("us/san-francisco", [37.7985, -122.3905], 82, { block: "connector/bay-bridge" });
    await t.page.keyboard.down("KeyW");
    await t.page.waitForTimeout(45_000);
    const held = await t.look();
    assert.ok(held.path.endsWith("/us/san-francisco") && !held.said);
    await t.picture("edge");
    t.gate.shut = false;
    await t.until("across once it loads", (n) => BRIDGE.test(n.said), 30);
    return t.end();
  },
  async "walk to Camden after the region list fails once"() {
    let requests = 0;
    const t = await begin("us/philadelphia", PHILADELPHIA, EAST, { ground: true, regionList: (route) => (++requests === 1 ? route.fulfill({ status: 503 }) : route.continue()) });
    const { page } = t, { history } = await t.look();
    await page.keyboard.down("KeyW");
    const arrived = await t.until("arrived in Camden after retrying the list", (n) => /^Camden$/.test(n.said), WALK_TO_CAMDEN);
    await page.keyboard.up("KeyW");
    assert.equal(arrived.history, history, "crossing added a page to go back to");
    assert.equal(requests, 2, "the failed region list got one successful retry");
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await page.waitForTimeout(500);
    assert.equal(requests, 2, "the region list fetched again after it had already loaded");
    return t.end();
  },
  async "show the Camden arrival only on crossing"() {
    const t = await begin("us/philadelphia", PHILADELPHIA, EAST, { ground: true });
    const { page } = t;
    await page.keyboard.down("KeyW");
    await t.until("arrived in Camden", (n) => n.path.endsWith("/us/camden") && /^Camden$/.test(n.said), WALK_TO_CAMDEN);
    await page.keyboard.up("KeyW");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Roam around Camden" }).click();
    await page.getByRole("button", { name: /Start/ }).last().click();
    await page.getByRole("button", { name: /Back to the map/ }).waitFor();
    await page.waitForTimeout(500);
    const arrival = page.locator("p[role=status]").filter({ hasText: /^Camden$/ });
    assert.equal(await arrival.count(), 0, "re-entering Roam repeated the last arrival");
    return t.end();
  },
  async "change to a car after the next map loads, then lose the car download once"() {
    const t = await begin("us/philadelphia", PHILADELPHIA, EAST);
    const { page } = t, cars = [];
    await page.evaluate(() => {
      window.rejections = [];
      window.addEventListener("unhandledrejection", (e) => window.rejections.push(String(e.reason)));
    });
    await page.route("**/drive/car.bin", (r) => cars.push(performance.now()) === 2 ? r.fulfill({ status: 503 }) : r.continue());
    await page.keyboard.down("KeyW");
    await t.until("warming Camden", (n) => n.maps === 2, 10);
    // Keep moving toward the neighbor until the prefetch has time to finish.
    await page.waitForTimeout(1800);
    await page.keyboard.up("KeyW");
    await page.keyboard.press("KeyF");
    await page.getByRole("button", { name: /Car|coupe/i }).first().click();
    await page.waitForTimeout(1500);
    await page.keyboard.press("KeyF");
    await page.keyboard.down("KeyW");
    await t.until("car recovered in Camden", (n) => n.path.endsWith("/us/camden"), 35);
    assert.deepEqual(await page.evaluate(() => window.rejections), [], "the handoff rejected without a handler");
    assert.equal(cars.length, 3, "expected the original car, one failure and a single retry");
    assert.ok(cars[2] - cars[1] >= 1000, "the car download retried immediately");
    assert.ok(await page.getByRole("button", { name: /Car/ }).first().isVisible());
    return t.end();
  },
  async "leave halfway across"() {
    const t = await begin("us/san-francisco", [37.7985, -122.3905], 82);
    await t.page.keyboard.down("KeyW");
    await t.until("over the bay", (n) => BRIDGE.test(n.said), 40);
    await t.page.keyboard.up("KeyW");
    await t.page.keyboard.press("Escape");
    await t.page.getByRole("button", { name: /Roam around San Francisco/ }).waitFor({ timeout: 10_000 });
    await t.page.waitForTimeout(4000);
    assert.equal(await t.page.locator("canvas[role=application]").count(), 1);
    await t.picture("left");
    return t.end();
  },
};
try {
  const only = process.env.ONLY, left = Object.entries(trips).filter(([name]) => !only || name.includes(only));
  // Four at a time, because a busy computer misses keys and drops frames.
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let next; (next = left.shift());) try { console.log(`✓ ${next[0]}: ${await next[1]()}`); } catch (e) { console.log(`✗ ${next[0]}: ${e.message}`); process.exitCode = 1; }
  }));
} finally { await browser.close(); }
