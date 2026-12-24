// Run against a production build with CHANNEL=chrome SITE=http://localhost:3517.
// Only the test driver knows these routes. The explorer sees thumb-stick and look input.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
const site = process.env.SITE ?? "http://localhost:3517";
const routes = {
  bay: JSON.parse(readFileSync(new URL("../../examples/bay/route.json", import.meta.url))).slice(124, 451),
  // I-676, OpenStreetMap ways 62154291 and 45333094.
  delaware: [[39.954976,-75.1464078],[39.9528789,-75.1343604],[39.9510809,-75.1240876],[39.9506868,-75.1224804]],
};
const browser = await chromium.launch({channel:process.env.CHANNEL,args:["--enable-gpu","--ignore-gpu-blocklist","--use-angle=metal","--mute-audio"]});
async function cross(key, mode, reverse) {
  const label = key+"-"+mode+(reverse?"-back":"");
  const viewport = {width:900,height:560};
  const recordVideo = process.env.VIDEO && mode === "drive" ? {dir: process.env.VIDEO, size:viewport} : undefined;
  const page = await browser.newPage({viewport, recordVideo});
  const errors = [];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if (/THREE.WebGLProgram|WebGL: INVALID/.test(m.text())) errors.push(m.text());});
  page.on("request",r=>{if (/\/(scene\.json|trees\.bin)$/.test(r.url())) errors.push(r.url());});
  await page.goto(site+"/places/index.json");
  const cities = JSON.parse(readFileSync(new URL("../../regions/"+key+".json",import.meta.url))).cities;
  const places = await page.evaluate(()=>JSON.parse(document.body.innerText));
  const ends = cities.map(id=>places.find(p=>p.id===id));
  if(reverse)ends.reverse();
  assert(ends.every(p=>p.roam==="regions/"+key));
  await page.evaluate(async ({key,mode,path})=>{
    document.body.innerHTML='<main style="position:fixed;inset:0"></main>';
    const {mountCity}=await import("/opencities.js");
    const [a,b]=path, facing=Math.atan2((b[1]-a[1])*Math.cos(a[0]*Math.PI/180),b[0]-a[0])*180/Math.PI;
    const city=await new Promise((onReady,onError)=>{
      window.closeMap=mountCity("main",{place:"regions/"+key,base:"/places",requireSquares:true,
        camera:{at:a,distance:280,rise:0.48,facing},onReady,onError});
    });
    const player=await city.explore("/avatars","a",a,facing);
    if (!player) throw Error("cannot enter city");
    // Street loading releases the initial landing after the first frame.
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    let doing;
    player.watch(status=>doing=status);
    if(mode==="drive") await player.use("coupe","blue","/drive/car.bin");
    if(mode==="fly"){await player.use("jetpack","blue","");player.hover(); for(let i=0;i<6;i++) player.jump();}
    if(mode==="fly"&&!doing?.hovering || mode==="drive"&&!doing?.driving)throw Error("mode did not engage");
    const [lat,lon]=city.place.center;
    const line=path.map(([y,x])=>[(x-lon)*111320*Math.cos(lat*Math.PI/180),(lat-y)*111320]);
    const distance=[0];
    for(let i=1;i<line.length;i++) distance.push(distance[i-1]+Math.hypot(line[i][0]-line[i-1][0],line[i][1]-line[i-1][1]));
    const total=distance.at(-1);
    const at=d=>{
      let i=1;
      while(i<line.length-1&&distance[i]<d)i++;
      return line[i-1].map((v,j)=>v+(line[i][j]-v)*(d-distance[i-1])/(distance[i]-distance[i-1]));
    };
    const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
    let last=player.at.clone(),direction=player.facing(), progress=0;
    const start=city.tileStatus().active;
    const began = performance.now();
    const state=window.trip={total,mode,start:city.location(),y:last.y,progress,maxStep:0,maxRise:0,maxError:0,low:Infinity,peak:0,frames:0};
    const tick=()=>{
      const {x,y,z}=player.at, step=Math.hypot(x-last.x,z-last.z);
      if(step>0.02)direction=Math.atan2(last.x-x,last.z-z);
      state.frames++;
      state.maxStep=Math.max(state.maxStep,step);
      state.maxRise=Math.max(state.maxRise,Math.abs(y-last.y));
      state.peak=Math.max(state.peak,y);
      last.copy(player.at);
      const separation=d=>{const [u,v]=at(d);return Math.hypot(u-x,v-z);};
      while(progress<total&&separation(progress+1)<separation(progress))progress++;
      state.progress=progress; state.y=y; state.at=city.location().at;
      state.maxError=Math.max(state.maxError,separation(progress));
      if(progress>total*.27 && progress<total*.78)state.low=Math.min(state.low,y);
      if(progress>total-6 || separation(progress)>35){
        player.push(0,0);
        state.done=true; state.elapsed=(performance.now()-began)/1000;
        state.end=city.tileStatus().active;
        state.released=start.filter(k=>!state.end.includes(k)).length;
        state.failed=[...city.tileStatus().failed,...city.sceneryStatus().failed];
        return;
      }
      const [tx,tz]=at(progress+(mode==="drive"?47:19)),desired=Math.atan2(x-tx,z-tz);
      if(mode==="drive") player.push(Math.max(-1,Math.min(1,wrap(direction-desired)*.48)),.85);
      else {
        player.look(wrap(player.facing()-desired)/.005,0);
        player.push(0,1);
      }
      requestAnimationFrame(tick);
    };
    tick();
  },{key,mode,path:reverse?routes[key].toReversed():routes[key]});
  let prior=-1, lastChange=Date.now(), capture=0;
  try {
    while(true){
      const s=await page.evaluate(()=>window.trip);
      if(errors.length) throw Error(errors[0]);
      if(s.progress>prior){prior=s.progress;lastChange=Date.now();}
      if(Date.now()-lastChange>9000) throw Error("stalled "+JSON.stringify(s));
      if(s.progress/s.total>=capture*.25 || s.done) {
        console.log(label,s.progress,s.y.toFixed(1),s.maxError.toFixed(1),s.at);
        if(process.env.CAPTURE)await page.screenshot({path:process.env.CAPTURE+"/"+label+"-"+capture+".jpg"});
        capture++;
      }
      if(s.done){
        console.log(label,JSON.stringify(s));
        assert(s.progress>s.total-7 && s.maxStep<12 && s.maxError<20);
        for (const [i,[lat,lon]] of [s.start.at,s.at].entries()) {
          const {center:[a,b],reach}=ends[i];
          assert(Math.max(Math.abs(lat-a), Math.abs(lon-b)*Math.cos(a*Math.PI/180))*111320<reach,"outside city");
        }
        assert(s.maxRise<(mode==="fly"?10:2));
        assert(mode==="fly"?s.peak>180&&s.low>100:s.low>10);
        assert.deepEqual(s.failed,[]);
        assert(s.released>0);
        break;
      }
      await page.waitForTimeout(250);
    }
  } finally {
    await page.evaluate(()=>closeMap());
    await page.close();
    if(recordVideo) await page.video().saveAs(recordVideo.dir+"/"+label+".webm");
  }
}
try {
  for(const key of process.env.REGION?[process.env.REGION]:Object.keys(routes)){
    const results=await Promise.allSettled((process.env.MODES??"walk,drive,fly").split(",").map(m=>cross(key,m,!!process.env.REVERSE)));
    for (const r of results) if(r.status==="rejected")console.error(r.reason);
    assert(results.every(r=>r.status==="fulfilled"));
  }
} finally { await browser.close(); }
