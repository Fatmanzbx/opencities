// Roams between San Francisco and Oakland on the running site, the way a visitor does: with the keyboard, or on a phone in the car.
// CHANNEL=chrome SITE=http://localhost:3517 node site/scripts/check-regions.mjs [folder for pictures]
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const site = process.env.SITE ?? "http://localhost:3517", out = process.argv[2];
const browser = await chromium.launch({ channel: process.env.CHANNEL, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });

/** Opens a city with someone already in the air at a spot, looking in a direction. */
async function begin(place, at, facing, { phone, car, block } = {}) {
  const context = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1200, height: 750 } });
  const page = await context.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(`**/places/${place}/place.json`, async (route) => { const r = await route.fetch(), p = await r.json(); p.walk = { at, facing }; await route.fulfill({ response: r, json: p }); });
  const gate = { shut: Boolean(block) };
  if (block) await page.route(`**/places/${block}/**`, (route) => (gate.shut ? route.abort() : route.continue()));
  await page.goto(`${site}/${place}`);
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
  for (let tries = 0; tries < 4 && !await hovering(); tries++) {
    await page.keyboard.press("KeyH");
    for (let i = 0; i < 3; i++) { await page.waitForTimeout(250); await page.keyboard.press("Space"); }
    await page.waitForTimeout(1200);
  }
  assert.ok(await hovering(), "nobody took off");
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
const BRIDGE = /Bay Bridge/, trips = {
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
  const only = process.env.ONLY, results = await Promise.allSettled(Object.entries(trips).filter(([name]) => !only || name.includes(only)).map(async ([name, run]) => { try { console.log(`✓ ${name}: ${await run()}`); } catch (e) { console.log(`✗ ${name}: ${e.message.slice(0, 400)}`); throw e; } }));
  if (results.some((r) => r.status === "rejected")) process.exitCode = 1;
} finally { await browser.close(); }
