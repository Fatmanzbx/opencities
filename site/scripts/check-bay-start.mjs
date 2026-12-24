// Fail the module before any app code can install a recovery handler.
import {chromium} from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({channel:process.env.CHANNEL,args:["--use-angle=metal","--ignore-gpu-blocklist","--enable-gpu"]});
const site = process.env.SITE ?? "http://127.0.0.1:3528/";
try {
  for (const [html,script] of [["drive","drive"],["index","trip"]]) {
    const page = await browser.newPage();
    let attempts = 0, offline = true;
    await page.route("**/"+script+".js*", route => {
      attempts++;
      return offline ? route.fulfill({status:502}) : route.continue();
    });
    await page.goto(new URL(html+".html",site).href);
    await page.locator("#retry").waitFor({timeout:5000});
    assert.ok(attempts > 0 && attempts <= 2);
    offline = false;
    await page.click("#retry");
    await page.waitForFunction(()=>window.drive?.snapshot().ready || window.crossing?.snapshot().active);
    console.log(script, "started after a failed module request and Retry");
    await page.close();
  }
} finally { await browser.close(); }
