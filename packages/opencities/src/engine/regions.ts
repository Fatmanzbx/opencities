import type { PaintName, Way } from "./explore/kit.ts";
import { createAreaWindow, type Area } from "./area-window.ts";
import { type CityView, mountCity, type Options } from "./view.ts";

/** Where a map is and how far it reaches from its center, in meters. */
export type Region = Area & { name: string; /** Where someone starts who picks this city on the map. */ start?: [lat: number, lon: number] };
type Walker = NonNullable<Awaited<ReturnType<CityView["explore"]>>>;
export type Shown = { node: HTMLElement; view: CityView; walker: Walker; remove: () => void };

/** The next map starts loading this far ahead, about ten seconds at the car's top speed. */
const AHEAD = 1500;
const EVERY = 100, FADE = 350, DEADLINE = 45_000, AGAIN = 8000;

/** Someone who roams out of one map goes on in the next, like a new region in a game. At most two maps are open at once. */
export function regions({ areas, first, holder, base, folder, avatar, car, options, prepare, onCross }: {
  areas: Region[];
  /** The map someone is already roaming in. */
  first: Shown & { id: string };
  /** The element the maps are stacked in. */
  holder: HTMLElement;
  base: string;
  /** The avatar's folder and name, and the file of the car. */
  folder: string; avatar: string; car: string;
  /** More options for each new map, such as what a tap on a building does. */
  options?: (region: Region, node: HTMLElement) => Partial<Options>;
  /** Sets the time of day and the weather of a new map before anyone sees it. */
  prepare?: (view: CityView) => void;
  onCross: (region: Region, shown: Shown) => void;
}) {
  const byId = new Map(areas.map((a) => [a.id, a]));
  /** A map that is no longer needed, but is still on the screen until the next one takes over. */
  let left: Shown | null = null;
  let shown: Shown = first, over = false, swapping = false, fading: ReturnType<typeof setTimeout> | undefined, tried = 0;
  let last: { at: [number, number]; time: number } | null = null, going: [north: number, east: number] = [0, 0];
  /** A spot on another map that someone picked, until they are there. */
  let bound: { at: [number, number]; done: (arrived: boolean) => void } | null = null;
  const arrive = (ok: boolean) => { const b = bound; bound = null; b?.done(ok); };
  const drop = (s: Shown) => { s.remove(); s.node.remove(); };

  const load = (id: string, signal: AbortSignal) => new Promise<Shown>((resolve, reject) => {
    const region = byId.get(id)!, node = document.createElement("div");
    Object.assign(node.style, { position: "absolute", inset: "0", opacity: "0", pointerEvents: "none" });
    node.inert = true;
    // Underneath, so nothing changes until someone crosses.
    holder.prepend(node);
    let remove = () => {}, settled = false;
    const end = (done: () => void) => { if (settled) return; settled = true; clearTimeout(timer); signal.removeEventListener("abort", stop); done(); };
    const fail = (e: unknown) => end(() => { remove(); node.remove(); reject(e); }), stop = () => fail(signal.reason);
    const timer = setTimeout(() => fail(new Error(`${region.name} took too long to open.`)), DEADLINE);
    signal.addEventListener("abort", stop, { once: true });
    if (signal.aborted) return stop();
    remove = mountCity(node, {
      ...options?.(region, node), place: id, base, onError: fail,
      onReady: (view) => void (async () => {
        prepare?.(view);
        const now = shown.view.pass(), walker = await view.explore(folder, avatar, bound || now ? within(region, bound?.at ?? now!.at) : undefined);
        if (!walker) throw new Error(`Nobody could enter ${region.name}.`);
        if (now && now.way !== "walk") await walker.use(now.way, now.coat, car);
        // A few pictures nobody sees, so the graphics card is ready before the crossing.
        await new Promise((r) => setTimeout(r, 400));
        end(() => { view.rest(true); resolve({ node, view, walker, remove }); });
      })().catch(fail),
    });
  });

  const window = createAreaWindow<Shown>({
    areas, first: { id: first.id, value: first }, load,
    release: (s) => { if (s === shown) left = s; else drop(s); },
    change: () => void swap(),
  });
  const retryRide = new WeakMap<Shown, { way: Way; coat: PaintName; after: number }>();

  /** Shows the map the person is in now. */
  async function swap() {
    if (swapping || over) return;
    const next = window.current();
    if (!next || next.value === shown) return;
    swapping = true;
    try {
      // They may have changed what they ride since the next map was loaded.
      const before = shown.view.pass(), there = next.value.view.pass();
      if (!before || !there) return;
      const { way, coat } = before;
      if (way !== there.way || coat !== there.coat) {
        const retry = retryRide.get(next.value);
        if (retry?.way === way && retry.coat === coat && performance.now() < retry.after) return;
        try { await next.value.walker.use(way, coat, car); }
        catch {
          retryRide.set(next.value, { way, coat, after: performance.now() + AGAIN });
          return;
        }
      }
      retryRide.delete(next.value);
      if (over || window.current()?.value !== next.value) return;
      const now = shown.view.pass();
      if (!now || now.way !== way || now.coat !== coat) return;
      const to = bound;
      if (to) {
        next.value.view.rest(false);
        if (!await next.value.view.visit(to.at) || over || window.current()?.value !== next.value) { next.value.view.rest(true); return arrive(false); }
      }
      const from = shown;
      shown = next.value;
      clearTimeout(fading);
      if (!to) shown.view.take(now);
      shown.view.rest(false);
      from.walker.held.clear();
      from.walker.push(0, 0);
      // The old map stays as a still picture under the new one while it fades in.
      from.view.rest(true);
      from.node.inert = true;
      from.node.style.pointerEvents = "none";
      for (const { value } of window.loaded()) value.node.style.zIndex = value === shown ? "1" : "0";
      const { style } = shown.node;
      shown.node.inert = false;
      style.pointerEvents = "";
      style.opacity = "1";
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) shown.node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE });
      fading = setTimeout(() => { if (from !== shown) from.node.style.opacity = "0"; }, FADE);
      if (left === from) { left = null; setTimeout(() => drop(from), FADE); }
      onCross(byId.get(next.id)!, shown);
      last = null; going = [0, 0];
      if (to) arrive(true);
    } finally { swapping = false; }
  }

  const timer = setInterval(() => {
    const now = shown.view.pass(), time = performance.now();
    if (!now) return;
    if (bound) {
      window.update(bound.at);
      void swap();
      const { pending, failed } = window.status();
      if (failed) { window.retry(); arrive(false); }
      // The map someone is in already holds the spot.
      else if (!pending && !swapping && window.current()?.value === shown) { const { at } = bound; void shown.view.visit(at).then(arrive); }
      return;
    }
    const [lat, lon] = now.at, wide = 111320 * Math.cos((lat * Math.PI) / 180);
    if (last && time > last.time) {
      const dt = (time - last.time) / 1000, k = Math.min(1, dt * 4);
      going = [going[0] + (((lat - last.at[0]) * 111320) / dt - going[0]) * k, going[1] + (((lon - last.at[1]) * wide) / dt - going[1]) * k];
    }
    last = { at: now.at, time };
    // Standing still, nothing new loads.
    const speed = Math.hypot(...going);
    window.update(now.at, speed > 2 ? [lat + (going[0] / speed) * (AHEAD / 111320), lon + (going[1] / speed) * (AHEAD / wide)] : undefined);
    void swap();
    if (window.status().failed && time - tried > AGAIN) { tried = time; window.retry(); }
  }, EVERY);

  return {
    status: () => ({ ...window.status(), shown: [...byId.keys()].find((id) => window.loaded().some((l) => l.id === id && l.value === shown)) ?? null }),
    /** Goes to a city, or to a spot on another map. Says whether they got there. */
    go(at: [lat: number, lon: number], city?: string) {
      const to = (city && byId.get(city)?.start) || at;
      if (over || !areas.some((a) => reaches(a, to))) return Promise.resolve(false);
      arrive(false);
      return new Promise<boolean>((done) => { bound = { at: to, done }; });
    },
    /** Stops looking for new maps. The one on the screen stays. */
    dispose() {
      if (over) return;
      over = true;
      arrive(false);
      clearInterval(timer);
      clearTimeout(fading);
      window.dispose();
      for (const child of [...holder.children]) if (child !== shown.node && child instanceof HTMLElement && child.inert) child.remove();
    },
  };
}

/** The nearest spot inside a map, a little away from its edge. */
function within({ center: [lat, lon], reach }: Region, [a, b]: [number, number]): [number, number] {
  const up = (reach - 50) / 111320, side = up / Math.cos((lat * Math.PI) / 180);
  return [Math.max(lat - up, Math.min(lat + up, a)), Math.max(lon - side, Math.min(lon + side, b))];
}

const reaches = ({ center: [lat, lon], reach }: Region, [a, b]: [number, number]) => Math.max(Math.abs(a - lat), Math.abs(b - lon) * Math.cos((lat * Math.PI) / 180)) * 111320 < reach;
const touch = (a: Region, b: Region) => {
  const wide = 111320 * Math.cos((a.center[0] * Math.PI) / 180), both = a.reach + b.reach;
  return Math.abs(a.center[0] - b.center[0]) * 111320 < both && Math.abs(a.center[1] - b.center[1]) * wide < both;
};
/** The places someone can roam to from here, right next to it or across an area that joins them. */
export function neighborsOf(areas: Region[], id: string) {
  const here = areas.find((a) => a.id === id);
  if (!here) return [];
  const near = areas.filter((a) => a !== here && touch(here, a)), joined = near.filter((a) => a.link).flatMap((l) => areas.filter((a) => a !== here && touch(l, a)));
  return [...new Set([...near, ...joined])].filter((a) => !a.link);
}
