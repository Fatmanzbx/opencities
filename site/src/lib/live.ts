import type { CityView } from "opencities/engine";
import { EMOJI, FLOOD, type Heard, pack, type Said, unpack } from "opencities-live/rules";

/** The small server in `live/`. Without it, as in every fork and local copy, nobody else is seen and nothing is sent. */
const SERVER = process.env.NEXT_PUBLIC_LIVE_URL?.replace(/\/$/, "");
export const LIVE = Boolean(SERVER);
const KEY = "opencities-live", DEVICE = "opencities-device", EVERY = 250, HIDDEN = 30_000, PING = 30_000;

/** Seeing others is on, unless someone turned it off here. */
export const wantsLive = () => { try { return localStorage.getItem(KEY) !== "off"; } catch { return true; /* storage is blocked */ } };
export const rememberLive = (on: boolean) => { try { if (on) localStorage.removeItem(KEY); else localStorage.setItem(KEY, "off"); } catch { /* storage is blocked */ } };

/**
 * A random id for this browser, made the first time it connects and kept on the device. The server allows each id two avatars, so a whole classroom on one network gets in.
 * It is no name and no fingerprint: clearing the site's data gives a new one. When storage is blocked, it lasts as long as the page.
 */
let device = "";
function deviceId() {
  if (device) return device;
  try { device = localStorage.getItem(DEVICE) ?? ""; } catch { /* storage is blocked */ }
  if (!/^[0-9a-f]{32}$/.test(device)) {
    device = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
    try { localStorage.setItem(DEVICE, device); } catch { /* storage is blocked */ }
  }
  return device;
}

export type Live = ReturnType<typeof goLive>;
/** Shows other people who roam the same map, and shows them this person's avatar. Only where someone stands in the 3D city is sent, and never anything typed. `count` hears how many people are here, null while not connected, or "full" when there is no free place. Then it asks again after 4 seconds, and once a minute. */
export function goLive({ view, place, avatar, name, names, car, count }: { view: CityView; place: string; avatar: string; /** The number of their name, and all names in the language of this page. */ name: number | null; names: string[]; car: string; count: (people: number | null | "full") => void }) {
  type Socket = InstanceType<typeof import("partysocket/ws").default>;
  let now = { view, place }, socket: Socket | null = null, turn = 0, last = "", said = 0, over = false, worn = false, tries = 0, hide: ReturnType<typeof setTimeout> | undefined, again: ReturnType<typeof setTimeout> | undefined;
  /** Everybody here, with their avatar. */
  const people = new Map<string, string>(), named = (n?: number) => (n === undefined ? "" : names[n] ?? "");
  const send = (m: Said) => socket?.send(JSON.stringify(m)), tell = () => count(socket?.readyState === 1 ? people.size + 1 : null);
  const empty = () => { people.clear(); now.view.walker()?.part(); };
  const close = () => { turn++; clearTimeout(again); socket?.close(); socket = null; empty(); tell(); };
  const open = async () => {
    close();
    if (over || worn || document.hidden) return;
    const mine = turn;
    const { default: Socket } = await import("partysocket/ws");
    if (mine !== turn) return;
    // After a few tries it stays quiet until the next map, so a server that is down costs nothing.
    const s = socket = new Socket(() => `${SERVER}/${now.place}?d=${deviceId()}`, [], { maxRetries: 4, minReconnectionDelay: 1000, maxReconnectionDelay: 15_000, maxEnqueuedMessages: 0 });
    s.addEventListener("open", () => { if (mine !== turn) return; last = ""; send({ t: "join", avatar, ...(name !== null && { name }) }); s.send("ping"); });
    s.addEventListener("close", (e) => { if (mine !== turn) return; empty(); tell(); if (e.code === FLOOD) close(); });
    s.addEventListener("message", (e) => {
      if (mine !== turn || e.data === "pong") return;
      let m: Heard;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === "full") { close(); count("full"); again = setTimeout(open, tries++ ? 60_000 : 4000); return; }
      if (m.t === "hello") { tries = 0; empty(); for (const p of m.people) { people.set(p.id, p.avatar); now.view.meet(p.id, p.avatar, unpack(p.at), car, named(p.name)); } tell(); }
      else if (m.t === "at") { const a = m.avatar ?? people.get(m.id); if (!a) return; const fresh = !people.has(m.id); people.set(m.id, a); now.view.meet(m.id, a, unpack(m.at), car, named(m.name)); if (fresh) tell(); }
      else if (m.t === "gone") { if (people.delete(m.id)) { now.view.walker()?.part(m.id); tell(); } }
      else if (m.t === "emoji") now.view.walker()?.say(EMOJI[m.n], m.id);
    });
  };
  const steps = setInterval(() => {
    const p = now.view.presence();
    // Whoever puts on a headset leaves the room until they take it off.
    if (!p) { if (socket) { worn = true; close(); } return; }
    if (worn) { worn = false; void open(); }
    if (socket?.readyState !== 1) return;
    const next = JSON.stringify({ t: "at", at: pack(p) } satisfies Said);
    if (next !== last) { last = next; socket.send(next); }
  }, EVERY);
  const pings = setInterval(() => { if (socket?.readyState === 1) socket.send("ping"); }, PING);
  /** Whoever looks at something else for a while leaves the room, and comes back with the page. */
  const seen = () => { clearTimeout(hide); if (document.hidden) hide = setTimeout(close, HIDDEN); else if (!socket) void open(); };
  document.addEventListener("visibilitychange", seen);
  void open();
  return {
    /** The person went on to another map. */
    move(view: CityView, place: string) { empty(); tries = 0; now = { view, place }; void open(); },
    /** One a second, as the server allows. */
    say(n: number) { if (performance.now() - said < 1050) return; said = performance.now(); now.view.walker()?.say(EMOJI[n]); if (socket?.readyState === 1) send({ t: "emoji", n }); },
    stop() { over = true; clearInterval(steps); clearInterval(pings); clearTimeout(hide); document.removeEventListener("visibilitychange", seen); close(); },
  };
}
