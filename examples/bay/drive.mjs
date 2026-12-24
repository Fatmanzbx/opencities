import { makeRoute } from "./journey.mjs";
import { startDrive } from "./driving.mjs";
import { createRoad } from "./road.mjs";

const el = id => document.getElementById(id);
const say = (id,text) => { if (el(id).textContent !== String(text)) el(id).textContent = text; };
function notice(message, retry = false) {
  say("message", message);
  el("notice").hidden = !message;
  el("retry").hidden = !retry;
}
async function resource(name) {
  const response = await fetch("./"+name, { signal:AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(name+" could not load");
  return name.endsWith(".json") ? response.json() : response.blob();
}

async function run() {
  const [region,profile,car] = await Promise.all(["region.json","profile.json","car.bin"].map(resource));
  const road = createRoad(makeRoute(region.route),profile), url = URL.createObjectURL(car);
  const drive = startDrive(region,road,url,el("map"));
  const keys = new Map(), pointers = new Map();
  const bindings = {ArrowUp:"gas",ArrowDown:"brake",ArrowLeft:"left",ArrowRight:"right",KeyW:"gas",KeyS:"brake",KeyA:"left",KeyD:"right"};
  let cruise = false, paused = false, rate = 1, frame = 0, last = 0, lastUI = 0, interacted = false;
  const pressed = id => [...keys.values(), ...pointers.values()].includes(id);
  const updateKeys = () => {
    if (pressed("gas") || pressed("brake")) cruise = false;
    for (const id of ["gas","brake","left","right"]) el(id).classList.toggle("down",pressed(id));
    interacted = true;
  };
  const release = () => { keys.clear(); pointers.clear(); updateKeys(); };
  for (const id of ["gas","brake","left","right"]) {
    const button = el(id);
    button.oncontextmenu = e => e.preventDefault();
    button.onpointerdown = e => {
      if (e.button !== 0) return;
      button.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId,id);
      updateKeys();
    };
    button.onpointerup = button.onpointercancel = button.onlostpointercapture = e => {
      pointers.delete(e.pointerId);
      updateKeys();
    };
  }
  window.addEventListener("keydown",e=>{
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (bindings[e.code]) { e.preventDefault(); keys.set(e.code,bindings[e.code]); updateKeys(); }
    if (e.code === "Space" && !e.repeat && e.target === document.body) { e.preventDefault(); el("pause").click(); }
  });
  window.addEventListener("keyup",e=>{ if (keys.delete(e.code)) updateKeys(); });
  window.addEventListener("blur",release);
  document.addEventListener("visibilitychange",()=>{
    last = 0;
    if (document.hidden) { release(); paused = true; }
  });
  el("cruise").onclick = () => { cruise = !cruise; paused = false; interacted = true; };
  el("pause").onclick = () => { paused = !paused; release(); };
  el("rate").onclick = () => { rate = rate===1 ? 6 : 1; };
  el("retry").onclick = () => drive.retry();
  window.addEventListener("online", () => drive.retry());
  window.addEventListener("pagehide",e=>{
    if (e.persisted) return;
    cancelAnimationFrame(frame);
    drive.dispose();
    URL.revokeObjectURL(url);
  });
  function display(s) {
    const place = s.active==="us/oakland" ? "Oakland" : s.active==="connector/bay-bridge" ? (s.tunnel ? "Yerba Buena Tunnel" : "Bay Bridge") : "San Francisco";
    say("place",place);
    say("distance",s.finished ? "Oakland City Hall" : ((s.total-s.meters)/1609.344).toFixed(1)+" mi to Oakland");
    say("mph",Math.round(s.speed*2.23694));
    say("pace",rate+"×");
    say("held",s.resident.length);
    say("released",s.released);
    say("squares",s.squares);
    say("bytes",(s.bytes/1048576).toFixed(1)+" MiB");
    say("height",Math.round(s.height*3.28084)+" ft");
    el("bar").style.transform = "scaleX("+(s.meters/s.total)+")";
    el("rate").setAttribute("aria-pressed",rate===6);
    el("pause").setAttribute("aria-pressed",paused);
    el("pause").setAttribute("aria-label",paused?"Resume":"Pause");
    el("cruise").setAttribute("aria-pressed",cruise && !s.finished);
    document.body.dataset.state = s.waiting ? "waiting" : "ready";
    if (s.finished) notice("You made it to Oakland City Hall.");
    else if (s.failed || s.tileError) notice(s.waiting ? "Holding your position until the road loads." : "Some map details are unavailable.", true);
    else if (s.waiting || !s.ready) notice(s.active ? "Waiting for the road ahead…" : "Getting the car ready…");
    else if (paused) notice("Paused · Resume to keep driving");
    else if (!interacted) notice(matchMedia("(pointer: coarse)").matches ? "Hold Gas to drive or tap Cruise for the full trip." : "Use arrow keys to drive or choose Cruise. Try 6× for a quick trip.");
    else notice("");
  }
  const snapshot = () => ({...drive.snapshot(),cruise,rate,paused});
  window.drive = { snapshot };
  function tick(now) {
    const dt = !last || paused || document.hidden ? 0 : Math.min(0.24,rate*(now-last)/1000);
    last = now;
    drive.step(dt,{gas:pressed("gas"),brake:pressed("brake"),left:pressed("left"),right:pressed("right"),cruise});
    if (now-lastUI > 85) { display(snapshot()); lastUI=now; }
    window.dispatchEvent(new Event("drive"));
    frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
}
el("restart").onclick = () => location.reload();
run().catch(error => {
  console.error(error);
  notice("Couldn't open the drive. Check your connection.",true);
  el("retry").onclick = () => location.reload();
  window.addEventListener("online",()=>location.reload(),{once:true});
});
