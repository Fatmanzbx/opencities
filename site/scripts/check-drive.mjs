// A real browser drive. Use SITE with a trailing slash and CHANNEL=chrome.
import {chromium} from "playwright-core";
import assert from "node:assert/strict";

const site = process.env.SITE ?? "http://127.0.0.1:3528/";
const browser = await chromium.launch({channel:process.env.CHANNEL, args:["--use-angle=metal","--ignore-gpu-blocklist","--enable-gpu","--enable-precise-memory-info","--js-flags=--expose-gc"]});
const mobile = !process.env.DESKTOP;
try {
  const context = await browser.newContext(mobile ? {viewport:{width:390,height:844},isMobile:true,hasTouch:true} : {viewport:{width:1280,height:760}});
  const page = await context.newPage(), errors = [], files = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("request", r => files.push(new URL(r.url()).pathname));
  page.on("console", m => { if (/THREE.WebGLProgram|WebGL: INVALID|too many active/i.test(m.text())) errors.push(m.text()); });
  const sf = "us/san-francisco", bridge = "connector/bay-bridge", oak = "us/oakland";
  let blockOakland = Boolean(process.env.BLOCK_OAKLAND);
  if (blockOakland) await page.route("**/us/oakland/place.json*", r => blockOakland ? r.fulfill({status:503,body:"Offline"}) : r.continue());
  const launch = await page.goto(new URL("drive.html",site).href);
  assert.equal(launch.status(), 200, "driving preview missing");
  const state = () => page.evaluate(() => window.drive.snapshot());
  await page.waitForFunction(() => window.drive?.snapshot().ready);
  assert.equal((await state()).active,sf);
  assert.ok(!files.some(f => f.includes(oak) || f.includes(bridge)));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),mobile?390:1280);
  await page.evaluate(()=>{
    const m = window.proof = {views:0,frames:0,previous:null,maxStep:0,peakSquares:0,peakBytes:0,areas:[],changes:[],invalid:[],inTunnel:false};
    const delta=(a,b)=>Math.hypot((a[0]-b[0])*111320,(a[1]-b[1])*87900);
    window.addEventListener("drive",()=>{
      const s=window.drive.snapshot(),p=m.previous;
      m.views=Math.max(m.views,s.resident.length+Number(!!s.pending),document.querySelectorAll('#map canvas[role=application]').length);
      m.peakSquares=Math.max(m.peakSquares,s.squares);
      m.peakBytes=Math.max(m.peakBytes,s.bytes);
      if (!s.active) return;
      if (s.tunnel) m.inTunnel=true;
      if (p) {
        const d=delta(s.at,p.at);
        m.maxStep=Math.max(m.maxStep,d);
        if (s.meters + 0.01 < p.meters || d>40 || !Number.isFinite(d) || !Number.isFinite(s.height)) m.invalid.push(s.meters);
      }
      if (m.areas.at(-1)!==s.active) {
        m.areas.push(s.active);
        if (p) m.changes.push({at:s.meters,from:p.active,to:s.active,step:delta(s.at,p.at),speed:[p.speed,s.speed],rise:s.height-p.height,heading:Math.abs((s.heading-p.heading+540)%360-180)});
      }
      m.previous=s;m.frames++;
    });
  });
  const initial = await state();
  console.log(JSON.stringify({startupBytes:initial.bytes,startupSquares:initial.squares}));
  const touch = mobile ? await context.newCDPSession(page) : null;
  async function hold(id,key,test) {
    if (touch) {
      const {x,y,width,height}=await page.locator("#"+id).boundingBox();
      await touch.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:x+width/2,y:y+height/2}]});
    } else await page.keyboard.down(key);
    await page.waitForFunction(test,null,{timeout:8000});
    if (touch) await touch.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    else await page.keyboard.up(key);
  }
  await hold("gas","ArrowUp",()=>drive.snapshot().speed>10);
  await hold("right","ArrowRight",()=>drive.snapshot().offset>0.28);
  await hold("brake","ArrowDown",()=>drive.snapshot().speed<0.05);
  const stopped=await state();
  await page.waitForTimeout(300);
  assert.ok(Math.abs((await state()).meters-stopped.meters)<0.1);
  console.log(JSON.stringify({stoppedAt:stopped.meters,mobile}));
  if (!process.env.HEALTHY) await context.setOffline(true);
  await page.click("#rate");
  await page.click("#cruise");
  if (!process.env.HEALTHY) {
    await page.waitForFunction(()=>drive.snapshot().waiting,null,{timeout:45000});
    const stuck=await state();
    assert.equal(stuck.active,sf);
    await page.waitForTimeout(700);
    const still=await state();
    assert.equal(still.meters,stuck.meters);
    assert.deepEqual(still.at,stuck.at);
    console.log(JSON.stringify({offlineAt:still.meters,held:still.active,preservedSpeed:still.speed}));
    await context.setOffline(false);
  }
  await page.waitForFunction(()=>drive.snapshot().active==="connector/bay-bridge",null,{timeout:65000});
  if (blockOakland) {
    await page.waitForFunction(()=>drive.snapshot().meters > 11840 || (drive.snapshot().waiting && drive.snapshot().failed==="us/oakland"), null, {timeout:180000});
    const held = await state();
    console.log(JSON.stringify({oaklandUnavailableAt:held.meters,held:held.active}));
    assert.ok(held.waiting && held.meters >= 11500 && held.meters <= 11820, "drove off the end of the connector");
    assert.equal(held.active,bridge);
    await page.waitForTimeout(500);
    assert.equal((await state()).meters,held.meters);
    blockOakland=false;
    await page.click("#retry");
  }
  await page.waitForFunction(()=>drive.snapshot().finished,null,{timeout:240000});
  const result=await state();
  const metrics=await page.evaluate(()=>{const {previous,...report}=window.proof;return report;});
  console.log(JSON.stringify({metrics,meters:result.meters,released:result.released,at:result.at,errors}));
  assert.deepEqual(metrics.areas,[sf,bridge,oak]);
  assert.equal(result.active,oak);
  assert.ok(result.meters>14880 && result.speed===0 && result.released>=1);
  assert.ok(metrics.views<=2 && metrics.inTunnel && metrics.peakSquares<152);
  assert.deepEqual(metrics.invalid,[]);
  for (const seam of metrics.changes) {
    assert.ok(seam.speed.every(v=>v>0) && Math.abs(seam.speed[0]-seam.speed[1])<10);
    assert.ok(Math.abs(seam.rise)<2 && seam.heading<20);
  }
  assert.ok(!files.some(f=>f.endsWith("/scene.json")));
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
