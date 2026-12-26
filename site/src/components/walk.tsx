"use client";
import { useHere } from "./here";
import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { isGear, isRide, type Landmark, type PaintName, PAINTS, type Way, WAYS } from "opencities/engine";
import { type CityView, type Options, neighborsOf, type Region, regions, type ShopCard, type Shown } from "opencities/engine";
import type { Listed } from "@/lib/brand";
import type { Key } from "@/lib/language";
import { goLive, LIVE, type Live, rememberLive, wantsLive } from "@/lib/live";
import { EMOJI, OUTFITS, PEOPLE } from "opencities-live/rules";
import { Hours, useOpen } from "./hours";
import { Back, useText } from "./text";

const KEY = "opencities-avatar", NAME = "opencities-name-number", FOLDER = "/avatars", CAR = "/drive/car.bin";
type Outfit = (typeof OUTFITS)[number];
/** People come in the hoodie, so only the other outfits are named. */
const nameOf = (person: string, outfit: Outfit) => (outfit === "hoodie" ? person : `${person}+${outfit}`);
const look = (person: string, outfit: Outfit) => `${FOLDER}/looks/${nameOf(person, outfit).replace("+", "-")}.webp`;
type Walker = Awaited<ReturnType<CityView["explore"]>>;
const KEYS: Record<string, string> = { KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down", KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right", ShiftLeft: "fast", ShiftRight: "fast" };
const HOVER = "M6.500 6a2 2 0 0 1 4 0v8h-4ZM13.500 6a2 2 0 0 1 4 0v8h-4ZM10.500 9h3M8.500 17v3.500M15.500 17v3.500";
/** The headset on the VR button. */
export const VR = "M4.500 7h15A1.500 1.500 0 0 1 21 8.500v7a1.500 1.500 0 0 1-1.500 1.500h-4l-2-2.500h-3L8.500 17h-4A1.500 1.500 0 0 1 3 15.500v-7A1.500 1.500 0 0 1 4.500 7ZM7 11h2.500M14.500 11H17";
/** A small drawing of each way to get around. */
const DRAWN: Record<Way, string> = {
  walk: "M13 3.200a1.600 1.600 0 1 0 0 3.200 1.600 1.600 0 0 0 0-3.200ZM8 12l1.500-3.500L12.500 8l2 3 3 1.200M12 8.500l-1 5.500 3 2.500 1 4.500M11 14l-1 3.500L7.500 21",
  coupe: "M4 12.500 6 7.500h9l4 5M3 12.500h17.500V17H3ZM7 17v1.700M17 17v1.700M6.500 14.700h.01M17.500 14.700h.01",
  carpet: "M2.500 11 17 7.500l4.500 4.500L7 15.500ZM2.500 11v1.800M4.800 13.200V15M7 15.500v1.800M17 7.500v-1.800M19.200 9.700V7.900M21.500 12v-1.800M8 11.800l8-2",
  duck: "M7.500 8.500a3 3 0 1 1 5.800 1c-.300.800-.800 1.500-1.300 2h4.500c2 0 3.500-1 4-2.500.500 5-2.500 9-8 9-5 0-8.500-2.500-8.500-6 1.200.800 2.400 1 3.500.700ZM13.300 8l2.700.700-2.900 1M10 7.700h.01",
  tub: "M2.500 11h19v1.500a5.500 5.500 0 0 1-5.500 5.500H8a5.500 5.500 0 0 1-5.500-5.500ZM7 18l-1 2.500M17 18l1 2.500M6 11V6.500a2 2 0 0 1 4 0M13 7.500h.01M16 5.500h.01M17.500 8.500h.01",
  saucer: "M8 10.800a4 4 0 0 1 8 0M2.500 13c0-1.300 4.200-2.300 9.500-2.300s9.500 1 9.500 2.300-4.200 2.800-9.500 2.800-9.500-1.500-9.500-2.800ZM8.500 18.500l-1 2.300M15.500 18.500l1 2.300M12 19v2.300",
  jetpack: HOVER,
  balloons: "M8.500 3a3.200 3.900 0 1 0 0 7.800 3.200 3.900 0 0 0 0-7.800ZM16 4.500a2.900 3.500 0 1 0 0 7 2.900 3.500 0 0 0 0-7ZM8.500 10.800 12 21M16 11.500 12 21",
  bird: "M2 8.500c3.500-2.500 6.500-1.500 8 2 1.500-4 5-5.500 9.500-4-2.500.800-4 2.500-4.500 5l3.500.800-4.500 1.700c-1.500 2-4 2.700-6.500 1.700M9.500 16.500l-1 3.500M12.500 16.800l.500 3.200",
  broom: "M21 3 10 14M10 14l-2.500-2.500L3 16l5 5 4.500-4.500ZM5.500 13.500l5 5M8 16l-2.500 2.500",
  cloud: "M7 18.500a4.200 4.200 0 0 1-.600-8.360 5.600 5.600 0 0 1 10.800-.940A4.700 4.700 0 0 1 17 18.500Z",
};

/** Roaming can start before the region list arrives. */
function findRegions(signal: AbortSignal, found: (areas: Region[]) => void) {
  const delays = [600, 1500, 3500];
  let tries = 0, loading = false, timer: ReturnType<typeof setTimeout> | undefined;
  const load = async () => {
    if (loading || signal.aborted || !navigator.onLine) return;
    clearTimeout(timer);
    loading = true;
    const attempt = new AbortController(), abort = () => attempt.abort();
    signal.addEventListener("abort", abort, { once: true });
    const deadline = setTimeout(abort, 4000);
    const areas = await fetch("/places/regions.json", { signal: attempt.signal, cache: "no-cache" })
      .then((r) => r.ok ? r.json() : null).catch(() => null);
    clearTimeout(deadline);
    signal.removeEventListener("abort", abort);
    loading = false;
    if (signal.aborted) return;
    if (Array.isArray(areas)) { stop(); found(areas); }
    else if (tries < delays.length) timer = setTimeout(load, delays[tries++]);
  };
  const online = () => { tries = 0; void load(); };
  const stop = () => {
    clearTimeout(timer);
    removeEventListener("online", online);
    signal.removeEventListener("abort", stop);
  };
  addEventListener("online", online);
  signal.addEventListener("abort", stop, { once: true });
  void load();
}

/** The way in: the largest button on the page, with the people you can be standing on it. */
export const WalkButton = ({ id, place, onClick }: { id: string; place: string; onClick: () => void }) => {
  const { t, count } = useText(), people = useHere().places[id] ?? 0;
  return (
    <button onClick={onClick} className="group relative flex h-30 lg:h-[clamp(7.5rem,min(28cqi,18dvh),9rem)] items-center overflow-hidden rounded-lg bg-linear-to-b from-[#7fb2dc] to-[#f6dcc0] ps-5 text-start text-black hover:brightness-105 max-sm:h-27 max-sm:ps-4">
      <span className="relative z-10 min-w-0 flex-1 text-[clamp(1.25rem,6.6cqi,1.7rem)] leading-[1.12] font-bold tracking-tight text-balance">{t("walk.in", { place })}{people > 0 && <span className="mt-1 block text-[0.72em] leading-tight font-semibold tracking-normal">{count("walk.with", people)}</span>}</span>
      <img src={`${FOLDER}/looks/crew-trio.webp`} alt="" className="h-full max-[22.5rem]:h-[78%] w-auto shrink-0 self-end transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none origin-bottom" />
    </button>
  );
};

/** Choosing a person and an outfit, then walking around the city as them. */
export function Walk({ places, area: areaId, box, layer, listen, dress, onCross, city, ready, step, reading, stop, headset, vrSlot, onAir, onWorn, onClose, onStep, onSwap }: { /** Whether a headset can show the city, and the keys of the pretend one. */ headset: { ready: boolean; keys: string | null }; /** Where the VR button goes among the small buttons. */ vrSlot: HTMLElement | null; /** Whether someone wears a headset. */ onWorn: (on: boolean) => void; /** The tour starts here, right away, with the avatar someone had last. */ stop?: Landmark | null; /** Goes back to choose another avatar. */ onSwap: () => void; /** Whether someone is in the air: hovering, flying or high up. */ onAir: (up: boolean) => void; places: Listed[]; /** The map someone is in now. */ area: string; /** What the maps are stacked in, and the one on the screen. */ box: RefObject<HTMLDivElement | null>; layer: RefObject<{ node: HTMLElement; remove: () => void } | null>; listen: (node: HTMLElement) => Partial<Options>; dress: (view: CityView) => void; onCross: (to: Region, shown: Shown) => void; city: RefObject<CityView | null>; ready: boolean; step: "pick" | "walk"; /** A building is chosen, so Escape closes it first. */ reading: boolean; onClose: () => void; onStep: (to: "walk" | null) => void }) {
  const { t, count } = useText(), [person, setPerson] = useState("a"), [outfit, setOutfit] = useState<Outfit>("hoodie"), [state, setState] = useState<"idle" | "loading" | "failed">("idle"), [help, setHelp] = useState(true), [known, setKnown] = useState(false);
  const [way, setWay] = useState<Way>("walk"), [coat, setCoat] = useState<PaintName>("red"), latest = useRef(0), wish = useRef({ way, coat });
  wish.current = { way, coat };
  const [driving, setDriving] = useState(false), [hovering, setHovering] = useState(false), [high, setHigh] = useState(false), [diving, setDiving] = useState(false), [car, setCar] = useState<"idle" | "loading" | "failed">("idle");
  const [vr, setVr] = useState<"none" | "ready" | "loading" | "on" | "failed">("none"), vrNow = useRef(vr);
  vrNow.current = vr;
  /** The pretend headset has keys instead of controllers, so it brings its own list. */
  const vrHelp = headset.keys ?? t("walk.vr.help");
  const wornNow = useRef(onWorn), worn = vr === "on";
  wornNow.current = onWorn;
  useEffect(() => { wornNow.current(worn); return () => wornNow.current(false); }, [worn]);
  const [big, setBig] = useState(false), bigNow = useRef(big);
  /** The list of ways to get around is open. */
  const [tray, setTray] = useState(false), trayNow = useRef(tray);
  const [shop, setShop] = useState<ShopCard | null>(null), shopNow = useRef(shop);
  /** The number of the name someone chose, or null. Every language has its own list, in the same order, so others read it in theirs. */
  const names = useMemo(() => t("walk.names").split("|"), [t]), [title, setTitle] = useState<number | null>(null), called = useRef("");
  called.current = title === null ? "" : names[title] ?? "";
  /** Other people here: the connection, whether someone wants it, how many are here, and the list of emoji. */
  const live = useRef<Live | null>(null), [social, setSocial] = useState(true), [here, setHere] = useState<number | null>(null), [full, setFull] = useState(false), [emoji, setEmoji] = useState(false), emojiNow = useRef(emoji), standing = useRef(areaId);
  emojiNow.current = emoji;
  const meet = () => { const view = city.current; if (LIVE && view && me.current) { live.current?.stop(); live.current = goLive({ view, place: standing.current, avatar: nameOf(person, outfit), name: title, names, car: CAR, count: (n) => { setFull(n === "full"); setHere(n === "full" ? null : n); } }); } };
  const mingle = () => { const on = !social; setSocial(on); rememberLive(on); if (on) meet(); else { live.current?.stop(); live.current = null; setFull(false); setEmoji(false); } area.current?.focus({ preventScroll: true }); };
  const say = (n: number) => { live.current?.say(n); setEmoji(false); area.current?.focus({ preventScroll: true }); };
  bigNow.current = big; trayNow.current = tray; shopNow.current = shop;
  /** Watches for the next city, and the map to leave when the roaming ends. */
  const next = useRef<ReturnType<typeof regions> | null>(null), left = useRef<(view: CityView) => void>(() => {});
  const listing = useRef<AbortController | null>(null);
  const [areas, setAreas] = useState<Region[]>([]);
  const me = useRef<Walker | null>(null), area = useRef<HTMLDivElement>(null), first = useRef<HTMLButtonElement>(null), done = useRef(onStep), readingNow = useRef(reading), closing = useRef(onClose), air = useRef(onAir);
  done.current = onStep; readingNow.current = reading; closing.current = onClose; air.current = onAir;
  useEffect(() => {
    try { const [p, o] = (localStorage.getItem(KEY) ?? "").split("+"); if (PEOPLE.includes(p)) setPerson(p); setOutfit(OUTFITS.find((x) => x === o) ?? "hoodie"); } catch { /* storage is blocked */ }
    try { const n = localStorage.getItem(NAME); if (n !== null && names[Number(n)]) setTitle(Number(n)); /* Names were typed at first. */ localStorage.removeItem("opencities-name"); } catch { /* storage is blocked */ }
    setSocial(wantsLive());
    setKnown(true);
    let held = city.current;
    left.current = (view) => { held = view; };
    return () => { air.current(false); live.current?.stop(); live.current = null; listing.current?.abort(); me.current = null; next.current?.dispose(); next.current = null; held?.leave(); };
  }, [city]);

  useEffect(() => { if (ready && step === "pick") first.current?.focus({ preventScroll: true }); }, [ready, step]);

  const start = async () => {
    const a = nameOf(person, outfit), request = new AbortController();
    listing.current?.abort();
    listing.current = request;
    setState("loading");
    try { localStorage.setItem(KEY, a); if (title !== null) localStorage.setItem(NAME, String(title)); else localStorage.removeItem(NAME); } catch { /* storage is blocked */ }
    try {
      const walker = await city.current?.explore(FOLDER, a, undefined, 0, stop ?? undefined);
      if (request.signal.aborted) return;
      if (!walker) return setState("failed");
      me.current = walker;
      setWay("walk"); setTray(false); setCar("idle");
      const watch = (w: NonNullable<Walker>) => w.watch((now) => { setDriving(now.driving); setHovering(now.hovering); setHigh(now.high); setDiving(now.diving); air.current(now.hovering || now.high); });
      watch(walker);
      walker.name(called.current);
      standing.current = areaId;
      if (social) meet();
      findRegions(request.signal, (areas) => {
        const view = city.current, here = layer.current;
        if (me.current !== walker) return;
        setAreas(areas);
        if (!view || !here || !areas.some((a) => a.id === areaId)) return;
        next.current = regions({
          areas, first: { id: areaId, node: here.node, view, walker, remove: here.remove }, holder: box.current!, base: "/places", folder: FOLDER, avatar: a, car: CAR,
          options: (_, node) => listen(node), prepare: dress,
          onCross: (to, shown) => { left.current(shown.view); me.current = shown.walker; watch(shown.walker); setShop(null); onCross(to, shown);
            shown.walker.name(called.current);
            standing.current = to.id;
            live.current?.move(shown.view, to.id);
            // Something else was chosen in the moment of crossing.
            const got = shown.view.pass(), { way: w, coat: c } = wish.current;
            if (got && (got.way !== w || (w === "coupe" && got.coat !== c))) void shown.walker.use(w, c, CAR).catch(() => {});
          },
        });
      });
      done.current("walk");
    } catch { if (!request.signal.aborted) setState("failed"); }
  };

  const quick = Boolean(stop) && state !== "failed", startNow = useRef(start);
  startNow.current = start;
  useEffect(() => { if (quick && ready && known && step === "pick" && state === "idle") void startNow.current(); }, [quick, ready, known, step, state]);

  /** Someone picked another city on the map, or a spot past the edge of this one. */
  const [going, setGoing] = useState(false), trip = useRef(0);
  const leave = async (at: [number, number], to?: string) => {
    const travel = next.current?.go(at, to), turn = ++trip.current;
    if (!travel) return;
    setGoing(true);
    const arrived = await travel;
    if (turn !== trip.current) return;
    setGoing(false);
    if (arrived) { setBig(false); area.current?.focus({ preventScroll: true }); } else if (to) setCar("failed");
  };

  /** The headset button shows only where one is connected, or where the browser runs in one. */
  useEffect(() => { setVr((now) => (now === "loading" || now === "on" ? now : headset.ready ? "ready" : "none")); }, [headset.ready]);
  const wear = async () => {
    if (vr === "on") return city.current?.unwear();
    setVr("loading");
    try {
      const on = await city.current?.wear(vrHelp, () => setVr((now) => (now === "on" ? "ready" : now)));
      setVr(on ? "on" : "failed");
      // People wear a headset on foot.
      if (on) { latest.current++; setWay("walk"); setCar("idle"); setTray(false); setBig(false); setShop(null); }
    } catch (error) { console.error(error); setVr("failed"); }
  };

  /** Whatever someone picks, they are on it or flying with it right away. */
  const use = async (next: Way, paint = coat) => {
    const before = [way, coat] as const, turn = ++latest.current;
    setWay(next); setCoat(paint); setHelp(true); setCar(isRide(next) ? "loading" : "idle");
    try { await me.current?.use(next, paint, CAR); if (turn === latest.current) setCar("idle"); } catch { if (turn === latest.current) { setWay(before[0]); setCoat(before[1]); setCar("failed"); } }
  };

  useEffect(() => {
    const leave = (e: KeyboardEvent) => { if (e.key !== "Escape" || vrNow.current === "on") return; if (emojiNow.current) setEmoji(false); else if (trayNow.current) setTray(false); else if (shopNow.current) setShop(null); else if (readingNow.current) closing.current(); else if (bigNow.current) setBig(false); else done.current(null); };
    addEventListener("keydown", leave);
    if (step !== "walk") return () => removeEventListener("keydown", leave);
    area.current?.focus({ preventScroll: true });
    const down = (e: KeyboardEvent) => {
      // The controllers move whoever wears a headset.
      if (e.metaKey || e.ctrlKey || e.altKey || vrNow.current === "on") return;
      // Space still presses a button someone has moved to.
      if (e.code === "Space" && e.target instanceof HTMLButtonElement) return;
      const once = { Space: () => me.current?.jump(), KeyH: () => me.current?.hover(), /* Its key before it was called Hover. */ KeyG: () => me.current?.hover(), KeyF: () => { setEmoji(false); setTray((o) => !o); }, ...(live.current && { KeyE: () => { setTray(false); setEmoji((o) => !o); } }) }[e.code];
      const quick = /^Digit([1-8])$/.exec(e.code);
      if (quick && live.current) { e.preventDefault(); if (!e.repeat) { live.current.say(Number(quick[1]) - 1); setEmoji(false); } }
      if (once) { e.preventDefault(); if (!e.repeat) once(); }
      if (KEYS[e.code]) { e.preventDefault(); me.current?.held.add(KEYS[e.code]); if (KEYS[e.code] === "fast" && !e.repeat) me.current?.dive(true); setHelp(false); }
    };
    const up = (e: KeyboardEvent) => { if (KEYS[e.code]) me.current?.held.delete(KEYS[e.code]); if (KEYS[e.code] === "fast") me.current?.dive(false); }, stop = () => { me.current?.held.clear(); me.current?.dive(false); };
    addEventListener("keydown", down); addEventListener("keyup", up); addEventListener("blur", stop);
    return () => { removeEventListener("keydown", leave); removeEventListener("keydown", down); removeEventListener("keyup", up); removeEventListener("blur", stop); };
  }, [step]);

  // Phones have no key to press, so their hint goes away by itself.
  useEffect(() => {
    if (step !== "walk" || !help || !matchMedia("(pointer: coarse)").matches) return;
    const fade = setTimeout(() => setHelp(false), 7000);
    return () => clearTimeout(fade);
  }, [step, help, driving]);

  const from = useRef<{ id: number; x: number; y: number; far: number } | null>(null);
  const spotOf = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2] as const; };
  const shopAt = (e: React.PointerEvent) => me.current?.shop(...spotOf(e)) ?? null;
  /** A shop's sign first, then the building. Anywhere else closes what was open. */
  const tap = (e: React.PointerEvent) => { const found = shopAt(e); setShop(found); setTray(false); setEmoji(false); if (!found) city.current?.tap(...spotOf(e)); };
  if (step === "pick" && quick) return <p role="status" className="pointer-events-none absolute inset-x-6 top-1/3 z-30 mx-auto w-fit glass rounded-lg px-5 py-3 text-lg font-semibold">{t("walk.loading")}</p>;
  if (step === "pick") return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/45 p-4" onPointerDown={(e) => { if (e.target === e.currentTarget) onStep(null); }}>
    <div role="dialog" aria-modal="true" aria-label={t("walk.pick")} className="w-full max-w-md rounded-xl border border-white/15 bg-[#0a0a0a]/95 p-4 text-white shadow-2xl">
      <div className="mb-3 flex items-center justify-between gap-2"><h2 className="text-2xl">{t("walk.pick")}</h2>
        <button onClick={() => onStep(null)} aria-label={t("walk.close")} className="-my-1.5 -me-1.5 grid size-11 place-items-center"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg></button></div>
      <div className="grid grid-cols-[2fr_3fr] gap-3">
        <img src={look(person, outfit)} alt="" width={360} height={600} className="h-full w-full rounded-lg bg-linear-to-b from-[#7fb2dc] to-[#f6dcc0] object-contain p-2" />
        <div role="group" aria-label={t("walk.person")} className="grid grid-cols-3 gap-2">
          {PEOPLE.map((a, i) => (
            <button key={a} ref={i ? undefined : first} onClick={() => setPerson(a)} aria-pressed={a === person} aria-label={t("walk.avatar", { n: i + 1 })} className={`overflow-hidden rounded-md border-2 hover:border-white ${a === person ? "border-[#f3c56b]" : "border-transparent"}`}>
              <img src={`${FOLDER}/looks/${a}.jpg`} alt="" width={160} height={160} className="aspect-square w-full object-cover" />
            </button>
          ))}
        </div>
      </div>
      <div role="group" aria-label={t("walk.outfit")} className="mt-3 grid grid-cols-4 gap-2">
        {OUTFITS.map((o) => (
          <button key={o} onClick={() => setOutfit(o)} aria-pressed={o === outfit} className={`overflow-hidden rounded-md border-2 bg-white/10 text-[13px] hover:border-white ${o === outfit ? "border-[#f3c56b]" : "border-transparent"}`}>
            <img src={look(person, o)} alt="" width={360} height={600} className="aspect-square w-full object-cover object-[50%_18%]" />
            <span className="block truncate px-1 py-1.5">{t(`walk.outfit.${o}`)}</span>
          </button>
        ))}
      </div>
      <label className="mt-3 block text-[15px]">{t("walk.name")}
        <select value={title ?? ""} onChange={(e) => setTitle(e.target.value === "" ? null : Number(e.target.value))} className="mt-1 block min-h-11 w-full rounded-lg border border-white/25 bg-[#232323] px-3 text-base text-white">
          <option value="">{t("walk.name.none")}</option>
          {names.map((x, n) => <option key={x} value={n}>{x}</option>)}
        </select>
        <span className="mt-1 block text-[13px]">{t("walk.name.note")}</span>
      </label>
      <div className="sticky -bottom-4 z-10 -mx-4 -mb-4 rounded-b-xl bg-[#0a0a0a] px-4 pt-3 pb-4">
      {LIVE && <div>
        <div role="group" aria-label={t("privacy.live")} className="grid grid-cols-2 gap-2">
          {[true, false].map((on) => <button key={String(on)} onClick={() => { setSocial(on); rememberLive(on); }} aria-pressed={social === on} className={`flex min-h-11 items-center justify-center gap-2 rounded-lg border-2 bg-white/10 px-2 text-[15px] font-medium hover:border-white ${social === on ? "border-[#f3c56b]" : "border-transparent"}`}><Seen on={on} />{t(on ? "live.public" : "live.private")}</button>)}
        </div>
        <p className="mt-1 text-[13px]">{t(social ? "live.public.note" : "live.private.note")}</p>
      </div>}
      <button disabled={!ready || state === "loading"} onClick={start} className={`${LIVE ? "mt-3 " : ""}min-h-12 w-full rounded-lg bg-[#f3c56b] text-lg font-semibold text-black hover:brightness-105 disabled:opacity-60`}>{t("walk.start")}</button>
      {(state !== "idle" || !ready) && <p role="status" className="mt-3 text-[15px]">{t(state === "failed" ? "walk.failed" : "walk.loading")}</p>}
      </div>
    </div>
    </div>
  );
  // The page waits. Whoever stands beside the person can still take them out.
  if (vr === "on") return (
    <>
      <button onClick={wear} className="absolute top-3 left-3 z-10 min-h-11 rounded-lg bg-[#f3c56b] px-4 text-lg font-semibold text-black hover:brightness-105">{t("walk.vr.leave")}</button>
      <p role="status" className="pointer-events-none absolute bottom-12 left-3 glass rounded-lg px-4 py-3 text-[15px] whitespace-pre-line">{vrHelp}</p>
    </>
  );
  return (
    <>
      <div ref={area} tabIndex={-1} role="application" aria-label={t("walk.keys")} className="absolute inset-0 cursor-grab touch-none outline-none active:cursor-grabbing"
        onPointerDown={(e) => { if (from.current) return; from.current = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { const f = from.current; if (!f && e.pointerType === "mouse") e.currentTarget.style.cursor = shopAt(e) ? "pointer" : ""; if (f?.id !== e.pointerId) return; f.far += Math.hypot(e.clientX - f.x, e.clientY - f.y); me.current?.look(e.clientX - f.x, e.clientY - f.y); f.x = e.clientX; f.y = e.clientY; }}
        onPointerUp={(e) => { const f = from.current; if (f?.id !== e.pointerId) return; from.current = null; if (f.far < 8 && !e.button) tap(e); }} onPointerCancel={() => { from.current = null; }} />
      <div className="absolute top-3 left-3 z-10 flex gap-2">
      <button onClick={() => onStep(null)} aria-label={t("walk.leave")} title={t("walk.leave")} className="min-h-11 min-w-11 glass rounded-lg px-4 text-[15px] font-medium max-sm:px-0"><Back /> <span className="max-sm:hidden">{t("walk.leave")}</span></button>
        {LIVE && <button onClick={mingle} onMouseDown={(e) => e.preventDefault()} aria-label={`${t(social ? "live.public" : "live.private")}${social && here && here > 1 ? `, ${count("live.here", here)}` : ""}${social && full ? `, ${t("live.full")}` : ""}. ${t(social ? "live.public.note" : "live.private.note")}`} title={t(social ? "live.public.note" : "live.private.note")} className="flex min-h-11 min-w-11 items-center justify-center gap-2 glass rounded-lg px-3 text-[15px] font-medium">
          <Seen on={social} />
          <span className="max-sm:hidden">{t(social ? "live.public" : "live.private")}</span>
          {social && full && <span role="status" className="text-[13px] sm:border-s sm:border-white/40 sm:ps-2 sm:text-[15px]">{t("live.full")}</span>}
          {social && here !== null && here > 1 && <span><span className="sm:hidden">{here}</span><span className="border-s border-white/40 ps-2 max-sm:hidden">{count("live.here", here)}</span></span>}
        </button>}
      </div>
      {vr !== "none" && vrSlot && createPortal(<button onClick={wear} disabled={vr === "loading"} aria-label={t(vr === "loading" ? "walk.vr.loading" : "walk.vr")} title={t("walk.vr")} className="grid size-11 place-items-center">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={vr === "loading" ? "animate-pulse" : ""} aria-hidden><path d={VR} /></svg>
      </button>, vrSlot)}
      {vr === "failed" && <p role="alert" className="absolute inset-x-6 top-1/3 mx-auto w-fit glass rounded-lg px-4 py-2 text-[15px]">{t("walk.failed")}</p>}
      {help && !shop && <p role="note" className={`pointer-events-none absolute inset-x-3 mx-auto w-fit ${LIVE ? "top-17 max-w-[max(17rem,calc(100%-24rem))] max-lg:top-48 max-lg:max-w-full" : "top-3 max-w-[calc(100%-30rem)]"} glass rounded-lg px-4 py-2 text-center text-[15px] pointer-coarse:hidden`}>{t(driving ? (way === "coupe" ? "walk.keys.drive" : "walk.keys.ride") : "walk.keys")}</p>}
      {help && !big && !shop && <p role="note" className="pointer-events-none absolute inset-x-6 top-48 mx-auto hidden w-fit landscape:max-lg:top-17 landscape:max-lg:right-3 landscape:max-lg:left-76 lg:landscape:top-17 lg:landscape:max-w-[calc(100%-25rem)] glass rounded-lg px-4 py-2 text-center text-[15px] pointer-coarse:block">{t(driving ? (way === "coupe" ? "walk.touch.drive" : "walk.touch.ride") : "walk.touch")}</p>}
      <SmallMap key={`${areaId} ${areas.length}`} next={neighborsOf(areas, areaId).map((a) => ({ id: a.id, name: places.find((p) => p.id === a.id)?.name ?? a.name, center: a.center }))} onLeave={leave} city={city} big={big} onBig={(to) => { setBig(to); if (!to) area.current?.focus({ preventScroll: true }); }} />
      {shop && !big && <Shop key={shop.id} shop={shop} onClose={() => { setShop(null); area.current?.focus({ preventScroll: true }); }} />}
      {!big && <Stick onMove={(x, y) => me.current?.push(x, y)} />}
      {!big && <div role="group" aria-label={t("walk.moves")} className="absolute right-3 bottom-12 z-30 flex gap-2 pointer-coarse:right-4 pointer-coarse:bottom-14 pointer-coarse:grid pointer-coarse:grid-cols-2">
        {/* First, so the other buttons stay where they are when it comes and goes. */}
        {high && <Move name={t("walk.down")} hint={t("walk.shift")} wide on={diving} onPress={() => me.current?.dive(true)} onRelease={() => me.current?.dive(false)} icon="M12 5v14M5.500 12.500 12 19l6.500-6.500" />}
        {here !== null && <Move name={t("live.emoji")} hint="E" wide on={emoji} onPress={() => { setTray(false); setEmoji(!emoji); }} icon="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8.500 14.500c.800 1.300 2 2 3.500 2s2.700-.700 3.500-2M9 9.500h.01M15 9.500h.01" />}
        <Move name={t("walk.hover")} hint="H" on={hovering} onPress={() => me.current?.hover()} icon={isGear(way) ? DRAWN[way] : HOVER} />
        <Move name={t("walk.jump")} hint={t("walk.space")} onPress={() => me.current?.jump()} icon="M12 19V5M5.500 11.500 12 5l6.500 6.500" />
      </div>}
      {!big && <button onClick={() => { setEmoji(false); setTray(!tray); }} onMouseDown={(e) => e.preventDefault()} aria-expanded={tray} className={`absolute top-29 left-34 flex min-h-11 max-w-[calc(100%-9.25rem)] touch-manipulation items-center gap-2 rounded-lg px-3 text-start text-black shadow-lg select-none landscape:max-lg:top-17 lg:top-auto lg:right-3 lg:bottom-28 lg:left-auto lg:min-h-18 lg:w-72 lg:max-w-none lg:gap-3 lg:rounded-xl lg:px-4 ${tray ? "bg-[#f3c56b]" : "bg-white hover:bg-[#fff3d9]"}`}>
        <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 max-lg:size-6 ${car === "loading" ? "animate-pulse" : ""}`} aria-hidden><path d={DRAWN[way]} /></svg>
        <span className="min-w-0 flex-1"><span className="block truncate text-[15px] leading-tight max-lg:sr-only">{t("walk.ways")}</span><span className="block truncate text-[15px] leading-tight font-semibold lg:text-xl">{t(`walk.way.${way}`)}</span></span>
        <kbd className="rounded border border-black/40 px-1.5 text-[12px] leading-5 max-lg:hidden pointer-coarse:hidden" aria-hidden>F</kbd>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 max-lg:size-3.5 ${tray ? "rotate-180" : ""} lg:-scale-y-100`} aria-hidden><path d="M5 9l7 7 7-7" /></svg>
      </button>}
      {!big && emoji && here !== null && <section aria-label={t("live.say")} className="ph-no-capture absolute right-3 bottom-28 z-40 w-[min(23rem,calc(100%-1.5rem))] lg:right-17 max-h-[calc(100%-11rem)] overflow-y-auto rounded-xl bg-white p-2 text-black shadow-2xl pointer-coarse:bottom-50 pointer-coarse:max-h-[calc(100%-17rem)] landscape:pointer-coarse:bottom-3 landscape:pointer-coarse:max-h-[calc(100%-1.5rem)]">
        <div className="grid grid-cols-8">
          {EMOJI.map((x, n) => <button key={x} onMouseDown={(e) => e.preventDefault()} onClick={() => say(n)} title={n < 8 ? String(n + 1) : undefined} className="grid aspect-square touch-manipulation place-items-center rounded-lg text-[26px] leading-none hover:bg-black/10">{x}</button>)}
        </div>
      </section>}
      {!big && tray && <section aria-label={t("walk.ways")} className="absolute inset-x-3 bottom-12 z-30 ml-auto max-w-lg rounded-xl bg-white p-3 text-black shadow-2xl lg:bottom-49 lg:left-auto lg:w-xl lg:max-w-none">
        <div role="group" aria-label={t("walk.ways")} className="grid grid-cols-4 gap-2 landscape:grid-cols-6 lg:grid-cols-6">
          {WAYS.map((w) => <Tile key={w} name={t(`walk.way.${w}`)} drawn={DRAWN[w]} on={w === way} onPick={() => { void use(w); if (w !== "coupe") { setTray(false); area.current?.focus({ preventScroll: true }); } }} />)}
          <button onClick={() => { setTray(false); area.current?.focus({ preventScroll: true }); }} aria-label={t("walk.close")} className="grid place-items-center rounded-lg hover:bg-black/6"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg></button>
        </div>
        {way === "coupe" && <div role="group" aria-label={t("walk.paint")} className="mt-3 flex justify-between gap-2">
          {(Object.keys(PAINTS) as PaintName[]).map((c) => <button key={c} onMouseDown={(e) => e.preventDefault()} onClick={() => void use("coupe", c)} aria-pressed={c === coat} aria-label={t(`walk.paint.${c}`)} title={t(`walk.paint.${c}`)} className={`h-11 flex-1 rounded-lg border border-black/25 ${c === coat ? "outline-3 outline-offset-2 outline-black" : "hover:outline-2 hover:outline-offset-2 hover:outline-black/40"}`} style={{ background: PAINTS[c] }} />)}
        </div>}
        <button onClick={onSwap} className="mt-3 min-h-11 w-full rounded-lg bg-black/6 font-semibold hover:bg-black/12">{t("walk.pick")}</button>
      </section>}
      {going && <p role="status" className="pointer-events-none absolute inset-x-6 top-1/3 z-30 mx-auto w-fit glass rounded-lg px-4 py-2 text-[15px]">{t("walk.loading")}</p>}
      {car === "failed" && <p role="alert" className="absolute inset-x-6 top-1/3 mx-auto w-fit glass rounded-lg px-4 py-2 text-[15px]">{t("walk.failed")}</p>}
    </>
  );
}

/** Two people when others can see you, and a lock when they can't. */
const Seen = ({ on }: { on: boolean }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0" aria-hidden><path d={on ? "M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7ZM2.500 20c0-3.600 2.900-6 6.500-6s6.500 2.400 6.500 6M16 4.300a3.500 3.500 0 0 1 0 6.400M18 14.500c2.100.800 3.500 2.800 3.500 5.500" : "M5 11h14v9.500H5ZM8 11V7.500a4 4 0 0 1 8 0V11M12 15v2"} /></svg>
);

/** One way to get around, in the list of them. */
const Tile = ({ name, drawn, on, onPick }: { name: string; drawn: string; on: boolean; onPick: () => void }) => (
  <button onClick={onPick} onMouseDown={(e) => e.preventDefault()} aria-pressed={on} className={`flex min-w-0 touch-manipulation flex-col items-center gap-1 rounded-lg px-0.5 pt-2.5 pb-2 text-[13px] leading-tight font-medium lg:text-[15px] ${on ? "bg-[#f3c56b]" : "bg-black/6 hover:bg-black/12"}`}>
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={drawn} /></svg>
    <span className="block w-full truncate text-center">{name}</span>
  </button>
);

/** One way to move. It acts as soon as it is pressed, or for as long as it is held if it has `onRelease`, and keeps the keyboard with the city, so Space still jumps after a click. */
function Move({ name, hint, icon, on, wide, busy, onPress, onRelease }: { name: string; hint: string; icon: string; on?: boolean; wide?: boolean; busy?: boolean; onPress: () => void; onRelease?: () => void }) {
  return (
    <button aria-pressed={on} disabled={busy} onMouseDown={(e) => e.preventDefault()} onPointerDown={(e) => { if (e.button !== 0) return; if (onRelease) e.currentTarget.setPointerCapture(e.pointerId); onPress(); }} onPointerUp={onRelease} onPointerCancel={onRelease} onKeyUp={onRelease} onBlur={onRelease} onKeyDown={(e) => { if (!e.repeat && (e.code === "Enter" || e.code === "Space")) { e.preventDefault(); onPress(); } }} onContextMenu={(e) => e.preventDefault()}
      className={`flex min-h-12 touch-manipulation items-center justify-center gap-2 rounded-lg px-3.5 text-[15px] font-medium select-none disabled:opacity-60 pointer-coarse:min-h-15 pointer-coarse:min-w-19 pointer-coarse:flex-col pointer-coarse:gap-0.5 pointer-coarse:px-2 pointer-coarse:text-[13px] ${wide ? "pointer-coarse:col-span-2 pointer-coarse:min-h-17" : ""} ${on ? "bg-[#f3c56b] text-black" : "glass"}`}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={busy ? "animate-pulse" : ""} aria-hidden><path d={icon} /></svg>
      {name}
      <kbd className={`rounded border px-1.5 text-[12px] leading-5 pointer-coarse:hidden ${on ? "border-black/40" : "border-white/40"}`} aria-hidden>{hint}</kbd>
    </button>
  );
}

export const KINDS = ["restaurant", "cafe", "fast_food", "clothes", "convenience", "hairdresser", "bar", "beauty", "pub", "bank", "supermarket", "pharmacy", "bakery"];
/** What the map records about a shop. Google Maps opens only when someone follows the link. */
function Shop({ shop, onClose }: { shop: ShopCard; onClose: () => void }) {
  const { t } = useText(), open = useOpen(), { week, now } = shop;
  const state = now && open(now, shop.day);
  const link = "font-medium text-[#9cc9ee] underline", place = shop.address ?? shop.at.join(",");
  return (
    <section aria-label={shop.name} className="absolute top-3 right-17 z-30 max-h-[calc(100%-8rem)] w-80 max-w-[calc(100%-5rem)] max-lg:top-17 max-sm:max-h-[calc(100%-20rem)] overflow-y-auto glass rounded-lg p-4 text-[15px]">
      <div className="flex items-start justify-between gap-2"><h2 className="text-xl leading-tight font-semibold wrap-anywhere">{shop.name}</h2>
        <button onClick={onClose} aria-label={t("walk.close")} className="-mt-2.5 -me-2.5 grid size-11 shrink-0 place-items-center"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg></button></div>
      <p>{t(KINDS.includes(shop.kind) ? (`shop.kind.${shop.kind}` as Key) : "shop.kind.other")}</p>
      {state && <p className={`mt-2 font-semibold ${now.open ? "text-[#8fe0a4]" : "text-[#ffb4a3]"}`}>{state}</p>}
      {shop.address && <p className="mt-2">{shop.address}</p>}
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        <a className={link} href={`https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: `${shop.name}, ${place}` })}`} target="_blank" rel="noopener noreferrer">Google Maps</a>
        {shop.website && <a className={link} href={shop.website} target="_blank" rel="noopener noreferrer">{t("shop.website")}</a>}
      </p>
      {week && <Hours week={week} today={shop.day} className="mt-3 text-[14px]" />}
      <p className="mt-3 text-[13px]">{t(week ? "shop.source.hours" : "shop.source")}</p>
    </section>
  );
}

/** Where you are, in the corner. Choosing a street goes there, and a larger map reaches the whole city. */
function SmallMap({ next, onLeave, city, big, onBig }: { /** Cities someone can go on to. */ next: { id: string; name: string; center: [number, number] }[]; /** Goes to a spot on another map. */ onLeave: (at: [number, number], city?: string) => void; city: RefObject<CityView | null>; big: boolean; onBig: (to: boolean) => void }) {
  const { t } = useText(), canvas = useRef<HTMLCanvasElement>(null), map = useRef<Awaited<ReturnType<CityView["map"]>>>(null), change = useRef(onBig), cities = useRef(next), leave = useRef(onLeave), size = useRef(big);
  change.current = onBig; leave.current = onLeave;
  useEffect(() => {
    let gone = false;
    city.current?.map(canvas.current!, () => { if (size.current) change.current(false); }, cities.current, (at, to) => leave.current(at, to)).then((m) => { if (gone) return m?.remove(); map.current = m; if (size.current) m?.big(true); });
    return () => { gone = true; map.current?.remove(); map.current = null; };
  }, [city]);
  useEffect(() => { if (size.current === big) return; size.current = big; map.current?.big(big); }, [big]);
  const tool = "grid size-11 place-items-center", icon = (d: string) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
  return (
    <section aria-label={t("walk.map")} className={`absolute overflow-hidden rounded-lg border-2 border-white shadow-lg ${big ? /* Over the other buttons on phones, and beside them on larger screens. */ "inset-3 z-40 lg:top-30 lg:right-17 lg:bottom-10 lg:left-10 lg:z-20" : "top-17 left-3 z-20 h-24 w-28 lg:top-auto lg:bottom-10 lg:h-36 lg:w-48"}`}>
      <canvas ref={canvas} className="block size-full cursor-pointer" />
      {big && <p className="pointer-events-none absolute top-2 left-2 glass rounded-lg px-3.5 py-2 text-[15px]">{t("walk.map")}</p>}
      <div className={`absolute grid ${big ? "top-2 right-2 glass rounded-lg" : "top-0 right-0"}`}>
        <button onClick={() => onBig(!big)} aria-label={t(big ? "walk.smaller" : "walk.bigger")} title={t(big ? "walk.smaller" : "walk.bigger")} className={big ? tool : "grid size-11 justify-items-end"}>{big ? icon("M6 6l12 12M18 6 6 18") : /* Drawn smaller than it can be tapped, to leave the map in sight. */ <span className="grid size-7 place-items-center self-start rounded-bl-lg bg-[#0a0a0a]/75 text-white [&>svg]:size-4">{icon("M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7")}</span>}</button>
        {big && <><button onClick={() => map.current?.zoom(0.6)} aria-label={t("tool.in")} className={tool}>{icon("M12 5v14M5 12h14")}</button><button onClick={() => map.current?.zoom(1.6)} aria-label={t("tool.out")} className={tool}>{icon("M5 12h14")}</button></>}
      </div>
    </section>
  );
}

/** A thumb stick for phones. Pushed all the way, it runs. In the car, up and down are the pedals. */
function Stick({ onMove }: { onMove: (x: number, y: number) => void }) {
  const [at, setAt] = useState<[number, number]>([0, 0]), R = 44;
  const move = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, k = Math.min(1, R / (Math.hypot(x, y) || 1));
    setAt([x * k, y * k]); onMove((x * k) / R, (-y * k) / R);
  };
  const stop = () => { setAt([0, 0]); onMove(0, 0); };
  return (
    <div aria-hidden onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e); }} onPointerUp={stop} onPointerCancel={stop} className="absolute bottom-16 left-5 hidden size-32 touch-none place-items-center glass rounded-full pointer-coarse:grid">
      <span className="size-14 rounded-full bg-white/85" style={{ transform: `translate(${at[0]}px, ${at[1]}px)` }} />
    </div>
  );
}
