// Public site integration. Opening a place must not fetch its neighbors until Roam.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const site = process.env.SITE ?? "http://localhost:3517";
const browser = await chromium.launch({ channel: process.env.CHANNEL, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=metal", "--mute-audio"] });
try {
  const list = await (await fetch(site + "/places/index.json")).json();
  for (const [index, from] of list.filter(p => p.roam).entries()) {
    const to = list.find(p => p.roam === from.roam && p.id !== from.id);
    const mobile = index % 2 === 1;
    const page = await browser.newPage({ viewport: mobile ? {width:390,height:844} : {width:1280,height:800}, isMobile: mobile, hasTouch: mobile, locale:"en-US" });
    const errors = [], regional = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("request", r => {
      const path = new URL(r.url()).pathname;
      if (path.startsWith("/places/regions/")) regional.push(path);
    });
    // Read the label where the player sees it and click the street underneath it.
    await page.addInitScript(() => {
      const write = CanvasRenderingContext2D.prototype.fillText;
      window.labels = new Map();
      CanvasRenderingContext2D.prototype.fillText = function (name, x, y, ...args) {
        if (this.canvas.isConnected) window.labels.set(name, [x,y]);
        return write.call(this, name, x, y, ...args);
      };
    });
    await page.goto(site+"/"+from.id);
    const button = name => page.getByRole("button",{ name, exact:true });
    const roam = button("Roam around").last();
    await roam.waitFor();
    assert.equal(regional.length,0);
    await roam.click();
    await page.getByRole("dialog").waitFor();
    await button("Start").click();
    await button("Make the map bigger").click();
    await page.waitForFunction(names => names.every(name=>window.labels.has(name)), [from.name,to.name]);
    const [x,y] = await page.evaluate(name => window.labels.get(name), to.name);
    const map = page.getByRole("region", { name:"Choose a street to go there" });
    await map.locator("canvas").click({ position: { x, y: y - 24 } });
    await map.getByText(to.name,{exact:true}).waitFor();
    await page.getByRole("button",{name:/Back to the map/}).click();
    await page.waitForURL(site+"/"+to.id);
    await roam.waitFor();
    assert.equal(regional.filter(path=>path.endsWith("/place.json")).length, 1);
    assert(regional.includes("/places/"+from.roam+"/place.json"));
    assert.deepEqual(errors,[]);
    console.log(from.id,"to",to.id, mobile ? "phone" : "desktop");
    await page.close();
  }
} finally { await browser.close(); }
