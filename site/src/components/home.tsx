"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { type CityView, type Landmark, mountCity, type Options, type Picked, type Region, type Shown, type Time } from "opencities/engine";
import { Music } from "./music";
import { NearButton, type OnNear, remember } from "./near";
import { track } from "@/lib/analytics";
import { type Listed } from "@/lib/brand";
import { Divider, WIDTH } from "./divider";
import { Footer, Header } from "./header";
import { ContributePanel, PickedPanel, UsePanel } from "./panels";
import { Contributors, Explorers } from "./explorers";
import { Search } from "./search";
import { addressIn, readAddress } from "@/lib/language";
import { Back, usePlaces, useText, useWhere } from "./text";
import { Handle, type Height, HEIGHTS } from "./sheet";
import { badgeOf, landmarkIn, nextOf, seenOf } from "@/lib/tour";
import { type Burst, Confetti } from "./confetti";
import { Cheer, progress, TourButton, TourNext, useProgress } from "./tour";
import { Walk, WalkButton, VR } from "./walk";
import { type Sky, TimeOfDay, Weather } from "./weather";
import { useHeadset } from "@/lib/headset";

const Explore = dynamic(() => import("./explore").then((m) => m.Explore), { ssr: false });
const World = dynamic(() => import("./world").then((m) => m.World), { ssr: false });
const Celebrate = dynamic(() => import("./celebrate").then((m) => m.Celebrate), { ssr: false });
/** Pages with their own address, so people can share them. */
export type Page = "contribute" | "use" | "explore";
export type To = { page?: Page; building?: string; /** Goes on from the last page instead of adding one to go back to. */ replace?: boolean };

/** Whether the panel is beside the map. On phones it covers the map, so there it stays closed during a flight. */
const beside = () => matchMedia("(min-width: 64rem)").matches;

export function Home({ places: all, id, page, building, touring, onGo }: { places: Listed[]; id: string; page?: Page; building?: string; /** A link asked for the tour, so it starts right away. */ touring?: boolean; onGo: (id: string, to?: To) => void }) {
  const { t, language } = useText(), { where } = useWhere(), said = useRef("");
  const places = usePlaces(all);
  const [picked, setPicked] = useState<Picked | null>(null), exploring = page === "explore", world = page === "contribute", away = exploring || world, panel = page === "contribute" ? "add" : page === "use" ? "use" : picked ? "picked" : "home";
  // What someone searched for stays out of the address. A crafted link could otherwise put words into the prompt people copy.
  const [subject, setSubject] = useState("");
  const [load, setLoad] = useState<{ id: string; state: "loading" | "ready" | "failed" | "no3d"; tileError: boolean }>({ id, state: "loading", tileError: false });
  const [attempt, setAttempt] = useState(0);
  const retry = () => { setLoad({ id, state: "loading", tileError: false }); setAttempt((n) => n + 1); };
  const box = useRef<HTMLDivElement>(null), side = useRef<HTMLDivElement>(null), city = useRef<CityView | null>(null), wanted = useRef(building), changed = useRef(onGo), /** The id of the page that is open, empty for a business. */ had = useRef<string | null>(null);
  const [full, setFull] = useState(false), [height, setHeight] = useState<Height>("open"), [rising, setRising] = useState(false), [width, setWidth] = useState(WIDTH), [open, setOpen] = useState(true);
  // The weather and time of day stay the same from one city to the next.
  const [sky, setSky] = useState<Sky>(null), skyNow = useRef<Sky>(null);
  const change = (to: Sky) => { skyNow.current = to; setSky(to); city.current?.weather(to); };
  // Shown once, the first time someone touches the map.
  const [hint, setHint] = useState<"new" | "shown" | "done">("new");
  useEffect(() => { if (hint !== "shown") return; const t = setTimeout(() => setHint("done"), 5000); return () => clearTimeout(t); }, [hint]);
  const [time, setTime] = useState<Time>("afternoon"), timeNow = useRef<Time>("afternoon");
  const pass = (to: Time) => { timeNow.current = to; setTime(to); city.current?.time(to); };
  const settle = useCallback((h: Height) => setHeight((was) => { setRising(was === "closed" && h !== "closed"); return h; }), []);
  // Walking fills the page, and leaving goes back to the map as it was.
  /** Someone wears a headset, where the tour can't take them anywhere yet. */
  const [worn, setWorn] = useState(false);
  const [stop, setStop] = useState<Landmark | null>(null), [walk, setWalk] = useState<"pick" | "walk" | null>(null), wasFull = useRef(false);
  // While someone walks, the panel shows only when they choose a building.
  const reading = walk === "walk" && panel === "picked";
  // A flight to a landmark keeps the panel beside the map, so the map doesn't change size at every stop. This holds it until the landmark's page is there.
  const [boarding, setBoarding] = useState(false), sided = !full || reading || (walk === "walk" && boarding);
  const place = places.find((p) => p.id === id)!;
  said.current = t("map.label", { place: place.name });
  const stroll = (to: "walk" | null) => { if (!to) { setStop(null); setAim(null); setCheer(null); setBoarding(false); } if (to) { track("roam started", { place: id }); wasFull.current = full; setFull(true); } else if (walk === "walk") setFull(wasFull.current); setWalk(to); };
  /** Choosing another avatar. Whoever is already walking stops first, or the choice would never close. */
  const swap = () => { stroll(null); setTimeout(() => setWalk("pick")); };
  const strollNow = useRef(stroll);
  strollNow.current = stroll;
  /** The map on the screen. Roaming into the next city changes it without opening anything again. */
  const layer = useRef<{ node: HTMLElement; remove: () => void } | null>(null), passed = useRef<string | null>(null), idNow = useRef(id);
  idNow.current = id;
  /** The area someone roamed into, when it isn't the city in the address. */
  const [area, setArea] = useState<Region | null>(null), areaNow = useRef(area);
  areaNow.current = area;
  // The address follows a moment after someone roams into the next city, whose map is already here.
  const state = load.id === id || load.id === area?.id ? load.state : "loading", tileError = state === "ready" && load.tileError;
  const [roamed, setRoamed] = useState(0);
  useEffect(() => { if (passed.current === null) { setRoamed((n) => n + 1); strollNow.current(null); } }, [id]);
  // Choosing a building closes Contribute or Use, which is no reason to stop walking.
  useEffect(() => { if (page) strollNow.current(null); }, [page]);

  // The map fills the page, and the whole screen where the browser allows it. iPhones only allow the first.
  const fill = (on: boolean) => {
    setFull(on);
    if (on) document.documentElement.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  };
  useEffect(() => {
    if (!full) return;
    const left = () => { if (!document.fullscreenElement && !walk) setFull(false); }, key = (e: KeyboardEvent) => { if (e.key === "Escape" && !walk) setFull(false); };
    document.addEventListener("fullscreenchange", left);
    addEventListener("keydown", key);
    return () => { document.removeEventListener("fullscreenchange", left); removeEventListener("keydown", key); };
  }, [full, walk]);
  changed.current = onGo;
  const reveal = useCallback((same = false) => { if (!same) side.current?.scrollTo(0, 0); setHeight((h) => (h === "closed" ? "open" : h)); setOpen(true); }, []);
  useEffect(() => { if (page === "contribute" || page === "use") reveal(); }, [page, reveal]);
  // The globe on Contribute needs the panel beside it.
  useEffect(() => { if (world) setFull(false); }, [world]);
  // Someone who arrives on Explore or Contribute doesn't wait for a city they can't see yet.
  const [seen, setSeen] = useState(!away);
  if (!away && !seen) setSeen(true);

  const listenNow = useRef<(node: HTMLElement) => Partial<Options>>(() => ({})), dressNow = useRef<(c: CityView) => void>(() => {}), strolling = useRef(false);
  /** The map of the city next door, while it opens behind the one on the screen. */
  const ahead = useRef<{ id: string; stop: () => void } | null>(null), crossNow = useRef<(to: Region, shown: Shown) => void>(() => {});
  /** Someone moved the view into the next city. Both maps already draw both cities, so the change can't be seen. */
  const enter = useCallback((node: HTMLElement, to: { id: string; name: string; center: [number, number]; reach: number; link?: boolean } | null) => {
    ahead.current?.stop();
    if (!to || layer.current?.node !== node || !city.current) return;
    const from = city.current, holder = document.createElement("div"), { goal } = from.gaze();
    holder.style.cssText = "position:absolute;inset:0;opacity:0;pointer-events:none";
    holder.inert = true;
    box.current!.prepend(holder);
    let over = false, remove = () => {};
    const stop = () => { if (over) return; over = true; if (ahead.current === mine) ahead.current = null; remove(); holder.remove(); }, mine = { id: to.id, stop };
    ahead.current = mine;
    remove = mountCity(holder, {
      ...listenNow.current(holder), place: to.id, base: "/places", label: said.current, onError: stop,
      camera: { at: goal.at, facing: (-goal.angle * 180) / Math.PI, rise: goal.rise, distance: goal.distance },
      onReady: (view) => void (async () => {
        dressNow.current(view);
        // It waits until the city they came from is in the new map too.
        const began = performance.now();
        await new Promise((r) => setTimeout(r, 300));
        while (!over && !view.joined() && performance.now() - began < 12_000) await new Promise((r) => setTimeout(r, 100));
        // Changing maps under a finger would end the drag.
        while (!over && from.dragging()) await new Promise((r) => setTimeout(r, 30));
        if (over || layer.current?.node !== node || strolling.current) return stop();
        over = true;
        ahead.current = null;
        view.adopt(from.gaze());
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const old = layer.current;
        holder.inert = false;
        holder.style.cssText = "position:absolute;inset:0;z-index:1";
        crossNow.current(to, { node: holder, view, remove } as unknown as Shown);
        setTimeout(() => { old.remove(); old.node.remove(); holder.style.zIndex = ""; }, 60);
      })(),
    });
  }, []);
  // The tour of the city on the screen, which can be the next one someone roamed into.
  const [tour, setTour] = useState<{ id: string; stops?: Landmark[] }>({ id }), [aim, setAim] = useState<string | null>(null), aimNow = useRef(aim), flying = useRef(false), told = useProgress();
  /** Whether a headset is there, for the VR button beside the weather and the one while roaming. */
  const headset = useHeadset(flying);
  /** Whether the column of map buttons is folded away, and where the VR button goes in it while roaming. */
  const [folded, setFolded] = useState<boolean | null>(null), [vrSlot, setVrSlot] = useState<HTMLElement | null>(null);
  // It starts folded on a phone. Until this runs, the classes below decide by the width, so nothing jumps.
  useEffect(() => setFolded((f) => f ?? !beside()), []);
  const [burst, setBurst] = useState<Burst | null>(null), [cheer, setCheer] = useState<{ text: string; half: boolean; next?: Landmark } | null>(null), [party, setParty] = useState<{ id: string; fresh: boolean } | null>(null);
  aimNow.current = aim;
  const pin = useCallback((c: CityView, to: string | null) => { const stops = c.place.landmarks ?? []; c.tour(stops.map((s) => ({ ...s, name: landmarkIn(s, language) })), seenOf(progress.read(), c.place.id, stops), to); }, [language]);
  const pinNow = useRef(pin);
  pinNow.current = pin;
  useEffect(() => { if (city.current) pin(city.current, aim); }, [pin, aim, told]);
  useEffect(() => { if (!cheer) return; const t = setTimeout(() => setCheer(null), cheer.next ? 8000 : 3500); return () => clearTimeout(t); }, [cheer]);
  /** Checks off a landmark the moment someone roaming gets there. */
  const visited = useRef((_: string) => {});
  visited.current = (b) => {
    const at = city.current?.place, was = at && progress.read()[at.id], begun = was?.begun, got = at?.landmarks && progress.visit(at.id, at.landmarks, b, flying.current);
    if (!at || !got) return;
    // Someone who passes another landmark on the way still goes on to the one they chose.
    const on = aimNow.current !== got.stop && at.landmarks!.find((s) => s.id === aimNow.current && !got.progress[at.id]?.seen[s.id]);
    if (aimNow.current === got.stop) setAim(null);
    if (!got.fresh && !got.stamped) return;
    const box = document.body.getBoundingClientRect(), [x, y] = [box.width / 2, box.height * 0.4], stop = at.landmarks!.find((s) => s.id === got.stop)!;
    const count = seenOf(got.progress, at.id, at.landmarks).length, half = got.fresh && count === 3;
    setBurst((was) => ({ n: (was?.n ?? 0) + 1, x, y, more: half }));
    setCheer({ text: got.fresh ? t("tour.checked", { name: landmarkIn(stop, language) }) : t("tour.flew"), half, next: on || nextOf(got.progress, at.id, at.landmarks!, stop.id) });
    if (!begun) track("tour started", { place: at.id });
    // A second time around is just for fun, so it isn't counted.
    if (got.fresh && !was?.done) track("landmark visited", { place: at.id, number: String(count) });
    // The first burst finishes before the big one starts.
    if (got.finished) track("tour finished", { place: at.id });
    if (got.fresh && count === at.landmarks!.length) { new Image().src = badgeOf(language, at.id).image; setTimeout(() => setParty({ id: at.id, fresh: true }), 1100); }
  };
  // Looks a few times a second, because getting there is the visit.
  useEffect(() => {
    if (walk !== "walk") return;
    const look = setInterval(() => { const c = city.current, stops = c?.place.landmarks, got = stops ? c.reached(stops) : [], been = progress.read()[c?.place.id ?? ""]?.seen ?? {}, stop = got.find((s) => !been[s.id]) ?? got[0]; if (stop) visited.current(stop.id); }, 200);
    return () => clearInterval(look);
  }, [walk]);
  /** Flies to a stop, and opens its page there. Any control takes over, and then the arrow still points the way. */
  const auto = useRef(0), fly = useCallback(async (stop: Landmark) => { const c = city.current, turn = ++auto.current, there = await c?.fly(stop); if (turn !== auto.current) return; setBoarding(false); if (there && city.current === c) { setAim(null); c!.open(stop); } }, []);
  /** Goes to a stop of the tour. From the map, it starts someone roaming near it. */
  const lead = useCallback((stop: Landmark) => { const at = city.current?.place.id; if (at && progress.begin(at)) track("tour started", { place: at }); setCheer(null); setAim(stop.id); if (strolling.current && beside()) city.current?.open(stop); else city.current?.select(null); if (strolling.current) void fly(stop); else { setBoarding(beside()); setStop(stop); setWalk("pick"); } }, [fly]);
  /** Someone went back to the map, so clicks there leave them on it. */
  const settled = useRef(false);
  const leadNow = useRef(lead), begins = useRef(stop);
  leadNow.current = lead; begins.current = stop;
  useEffect(() => { if (walk !== "walk" || !begins.current) return; const s = begins.current; if (beside()) city.current?.open(s); const go = setTimeout(() => void fly(s), 900); return () => clearTimeout(go); }, [walk, fly]);
  /** A friend's badge led here, so the tour starts once the city is ready. */
  const asked = useRef(touring);
  useEffect(() => { if (!asked.current || load.state !== "ready" || !tour.stops) return; asked.current = false; const next = nextOf(progress.read(), tour.id, tour.stops); if (next) lead(next); }, [load.state, tour, lead]);
  /** What a map tells the page, for as long as it is the one on the screen. */
  const listen = useCallback((node: HTMLElement): Partial<Options> => ({
    onTileError: (failed) => { if (layer.current?.node === node) setLoad((l) => ({ ...l, tileError: failed })); },
    onEdge: (to) => enter(node, to),
    // A gold pin flies people there, and a checked one opens its page.
    onStop: (stop) => { if (layer.current?.node !== node || !city.current || progress.read()[city.current.place.id]?.seen[stop.id] || (!strolling.current && settled.current)) return false; leadNow.current(stop); return true; },
    onPick: (p) => {
      // Buildings between two cities belong to neither, so they have no page.
      if (layer.current?.node !== node || (p && areaNow.current?.link)) return;
      // Landing opens the page that has been there since takeoff, so it stays where someone scrolled it.
      const same = Boolean(p) && p!.type !== "business" && p!.id === had.current;
      setPicked(p);
      if (p) setBoarding(false);
      // Clicking empty ground changes the page only if it closes a building.
      if (p || had.current !== null) changed.current(idNow.current, { building: p && p.type !== "business" ? p.id : undefined });
      had.current = p ? (p.type === "business" ? "" : p.id) : null;
      if (p) reveal(same);
    },
  }), [reveal, enter]);
  const dress = useCallback((c: CityView) => { c.weather(skyNow.current); c.time(timeNow.current); pinNow.current(c, null); }, []);

  useEffect(() => {
    if (!seen) return;
    const close = () => { if (passed.current !== null) return; ahead.current?.stop(); city.current = null; layer.current?.remove(); layer.current?.node.remove(); layer.current = null; };
    // The map of this city is already here, because someone roamed into it.
    if (passed.current === id) { passed.current = null; return close; }
    setLoad({ id, state: "loading", tileError: false });
    setArea(null);
    const node = document.createElement("div");
    node.style.cssText = "position:absolute;inset:0";
    box.current!.append(node);
    const mine = () => layer.current?.node === node;
    layer.current = { node, remove: () => {} };
    layer.current.remove = mountCity(node, {
      ...listen(node), place: id, base: "/places", label: said.current,
      onReady: (c) => { if (!mine()) return; city.current = c; setLoad((l) => ({ ...l, state: "ready" })); setTour({ id: c.place.id, stops: c.place.landmarks }); setAim(null); dress(c); if (wanted.current) { c.select(wanted.current); wanted.current = undefined; } },
      onError: (e) => { if (mine()) setLoad({ id, state: /3D/.test(e.message) ? "no3d" : "failed", tileError: false }); },
    });
    return close;
  }, [id, seen, listen, dress, attempt]);

  /** Someone roamed out of one map and into the next. */
  const cross = useCallback((to: Region, shown: Shown) => {
    layer.current = shown;
    city.current = shown.view;
    setTour({ id: shown.view.place.id, stops: shown.view.place.landmarks }); setAim(null);
    setPicked(null); had.current = null;
    setArea(to);
    if (to.link || to.id === idNow.current) return;
    passed.current = to.id;
    setLoad({ id: to.id, state: "ready", tileError: false });
    changed.current(to.id, { replace: true });
  }, []);
  crossNow.current = cross; listenNow.current = listen; dressNow.current = dress; strolling.current = walk === "walk";
  useEffect(() => { if (walk === "walk") ahead.current?.stop(); }, [walk]);
  // Between two cities there is no map to come back to, so leaving opens the last city again.
  useEffect(() => {
    if (walk === "walk" || !areaNow.current) return;
    if (areaNow.current.link) setAttempt((n) => n + 1);
    setArea(null);
  }, [walk]);
  // The name of the next city shows for a moment, like a new region in a game.
  const [arrived, setArrived] = useState<string | null>(null);
  useEffect(() => {
    if (!area || walk !== "walk") return setArrived(null);
    setArrived(places.find((p) => p.id === area.id)?.name ?? area.name);
    const t = setTimeout(() => setArrived(null), 3500);
    return () => clearTimeout(t);
  }, [area, walk, places]);

  /** Opens a page, or the city itself. */
  const show = useCallback((to?: Page) => { city.current?.select(null); side.current?.scrollTo(0, 0); onGo(id, { page: to }); }, [id, onGo]);
  const go = useCallback((p: Listed) => {
    if (p.id === id) return show();
    setPicked(null); had.current = null;
    onGo(p.id);
  }, [id, onGo, show]);
  // The visitor asked for the closest city. It becomes their default once it is on screen.
  const [note, setNote] = useState<{ place?: string } | null>(null), waiting = useRef<{ id: string; spot: Parameters<typeof remember>[0] } | null>(null);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), 6000); return () => clearTimeout(t); }, [note, id]);
  useEffect(() => { if (waiting.current?.id === id) remember(waiting.current.spot); waiting.current = null; }, [id]);
  const near = useCallback<OnNear>((p, spot) => {
    setNote(p ? { place: p.name } : {});
    if (!p || !spot) return;
    if (p.id === id) return remember(spot);
    waiting.current = { id: p.id, spot };
    // "/" is about to mean the new city, so the page being left gets its own address and Back returns to it.
    const at = readAddress(location.pathname);
    if (at?.rest === "/") history.replaceState(null, "", addressIn(at.language ?? "en", `/${id}`));
  }, [id]);
  const add = useCallback((name: string) => { setSubject(name); show("contribute"); }, [show]);
  const close = useCallback(() => onGo(id), [id, onGo]);
  const buildings = useCallback(() => city.current?.facts ?? {}, []);
  const sights = useCallback(() => city.current?.sights ?? {}, []);
  const select = useCallback((b: string) => city.current?.select(b), []);
  const find = (className: string) => <Search className={className} places={places} place={place} buildings={buildings} sights={sights} onPlace={go} onBuilding={select} onAdd={add} />;

  return (
    <div className="flex h-dvh flex-col">
      {!full && (
        <Header middle={<>
          <div className="mx-auto hidden w-full max-w-2xl gap-2.5 md:flex">{find("min-w-0 flex-1")}<NearButton short places={places} onFound={(p, spot) => { near(p, spot); if (p) go(p); }} /></div>
          <button onClick={() => show("explore")} aria-label={t("search")} className="-me-2 ms-auto grid size-11 shrink-0 place-items-center md:hidden"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 21 21" /></svg></button>
          <NearButton short places={places} onFound={(p, spot) => { near(p, spot); if (p) go(p); }} className="-me-2 border-transparent max-[379px]:hidden md:hidden" />
        </>} />
      )}
      <div className="relative flex min-h-0 flex-1 flex-row rtl:flex-row-reverse" style={{ "--side": `${width}px`, "--panel": HEIGHTS[height], "--map": full ? "0px" : HEIGHTS[height === "tall" ? "open" : height] } as React.CSSProperties}>
        <div hidden={!sided} inert={boarding && walk === "walk" && !reading} className={`z-10 flex-col bg-page max-lg:absolute max-lg:z-35 max-lg:overflow-hidden max-lg:inset-x-0 max-lg:bottom-0 max-lg:h-(--panel) max-lg:border-t max-lg:border-line max-lg:transition-[height] max-lg:duration-250 motion-reduce:transition-none lg:w-(--side) lg:flex-none lg:border-r lg:border-line ${!sided ? "" : open || reading ? "flex" : "flex lg:hidden"}`}>
        <Handle title={panel === "home" ? t("tagline") : panel === "picked" ? (picked?.type === "business" ? picked.business.name : picked?.type === "sight" ? picked.sight.name : picked?.edit?.name ?? picked?.facts.name ?? t("unnamed")) : panel === "add" ? t("contribute") : t("use")} height={height} onHeight={settle} />
        <main ref={side} className={`min-h-0 flex-1 overflow-y-auto ${height === "closed" ? "max-lg:invisible" : ""} px-4 pt-1 pb-4 [scrollbar-width:thin] sm:px-5 sm:pb-5 lg:pt-5`}>
          <div className={`@container mx-auto grid max-w-xl gap-4 max-sm:gap-3 ${panel === "home" ? "lg:min-h-full lg:grid-rows-[auto_1fr_auto] lg:gap-6" : ""}`}>
            {panel !== "home" && <button onClick={() => show()} className="-my-1 -ms-2 min-h-11 justify-self-start rounded-lg px-2 font-medium text-link">{reading ? `✕ ${t("walk.close")}` : <><Back /> {t("back", { place: place.name })}</>}</button>}
            {panel === "home" && (
              <>
                <div className="grid gap-2 max-sm:gap-1.5 lg:gap-3">
                  <h1 className="text-[1.9rem] leading-[1.08] lg:text-[clamp(1rem,6.6cqi,2.2rem)] max-sm:text-[clamp(1.15rem,5.2vw,1.4rem)]">{t("tagline")}</h1>
                  <p className="label">{t("home.open")}</p>
                </div>
                <div className="grid content-start gap-2 pt-1 max-sm:gap-2.5 max-sm:pt-0 lg:gap-3 lg:pt-0">
                  <WalkButton id={place.id} place={place.name} onClick={() => { if (walk) swap(); else setWalk("pick"); }} />
                  <div className="grid grid-cols-2 gap-2 max-sm:gap-2.5 lg:gap-3">
                    <Half icon="M4 20V9l6-3.5V20M10 20v-9h6v9M2.5 20h15M19 3v6M16 6h6" color="bg-[#0b5cad] text-white" onClick={() => add("")}>{t("home.contribute")}</Half>
                    <Half icon="M8 6.5 2.5 12 8 17.5M16 6.5l5.5 5.5-5.5 5.5M13.5 4.5l-3 15" color="bg-[#1d6b4c] text-white" onClick={() => show("use")}>{t("home.use")}</Half>
                  </div>
                  <Action icon="M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19ZM2.5 12h19M12 2.5c2.8 2.6 4.2 5.8 4.2 9.5s-1.4 6.9-4.2 9.5c-2.8-2.6-4.2-5.8-4.2-9.5s1.4-6.9 4.2-9.5Z" color="bg-[#f3c56b] text-black" onClick={() => show("explore")}>{t("explore")}</Action>
                  <Explorers />
                  <Contributors />
                </div>
              </>
            )}
            {panel === "add" && <ContributePanel subject={subject} places={places} />}
            {panel === "use" && <UsePanel place={place} />}
            {panel === "picked" && picked && <PickedPanel picked={picked} place={place}>{picked.type !== "business" && <TourNext place={tour.id} stops={tour.stops} id={picked.id} onAim={lead} onBadge={() => setParty({ id: tour.id, fresh: false })} />}</PickedPanel>}
            {panel === "home" && <Footer />}
          </div>
        </main>
        </div>
        {!full && <Divider width={width} open={open} onWidth={setWidth} onOpen={setOpen} />}
        <div className={`relative bg-[#0a0a0a] max-lg:absolute max-lg:inset-x-0 max-lg:top-0 max-lg:bottom-(--map) lg:flex-1 ${rising ? "max-lg:[transition:bottom_0s_.25s]" : ""} ${away ? "invisible" : ""}`}>
          {world && <World places={places} current={place} onPick={go} />}
          {/* Hidden while a globe shows, so only one 3D view runs at a time. */}
          <div ref={box} onPointerDown={(e) => { if (e.pointerType === "touch") setHint(!e.isPrimary ? "done" : hint === "new" ? "shown" : hint); }} className={away ? "hidden" : "absolute inset-0 isolate"} />
          {arrived && <p role="status" className="pointer-events-none absolute inset-x-3 top-[22%] z-20 mx-auto w-fit glass rounded-lg px-6 py-3 text-center text-3xl font-semibold tracking-tight max-lg:top-[30%] max-lg:px-4 max-lg:py-2 max-lg:text-lg">{arrived}</p>}
          {walk && <Walk key={roamed} places={places} area={area?.id ?? id} box={box} layer={layer} listen={listen} dress={dress} onCross={cross} city={city} ready={state === "ready"} step={walk} reading={reading} stop={stop} onSwap={swap} headset={headset} vrSlot={vrSlot} onAir={(up) => { flying.current = up; }} onWorn={setWorn} onClose={() => city.current?.select(null)} onStep={(to) => { if (!to && walk === "walk") settled.current = true; stroll(to); }} />}
          {note && !walk && <p role="status" className="pointer-events-none absolute inset-x-3 bottom-10 z-10 mx-auto w-fit glass rounded-lg px-3.5 py-2 text-center text-[15px] leading-snug">{note.place ? t("near.found", { place: note.place }) : t("near.failed")}</p>}
          {hint === "shown" && !note && !cheer && !tileError && <p role="note" className="pointer-events-none absolute inset-x-3 bottom-10 mx-auto w-fit glass rounded-lg px-3.5 py-2 text-center text-[15px] leading-snug">{t("map.tilt2")}<br />{t("map.twist")}</p>}
          {state !== "ready" && <div className="pointer-events-none absolute inset-x-6 top-1/2 grid justify-items-center gap-2 text-center text-white">
            <p role="status" className="label">{state === "no3d" ? t("map.no3d") : t(state === "loading" ? "map.loading" : "map.failed", { place: place.name })}</p>
            {state === "failed" && <button type="button" onClick={retry} className="pointer-events-auto min-h-11 glass rounded-lg px-4 text-[15px] font-medium">{t("map.retry")}</button>}
          </div>}
          {tileError && <div className="absolute inset-x-3 bottom-7 mx-auto flex w-fit max-w-[calc(100%-1.5rem)] items-center gap-2 glass rounded-lg ps-3">
            <p role="status" className="label">{t("map.tilesFailed")}</p>
            <button type="button" onClick={() => city.current?.retryTiles()} className="min-h-11 rounded-e-lg px-3 text-[15px] font-medium underline">{t("map.retry")}</button>
          </div>}
          <button hidden={walk === "walk"} onClick={() => show("explore")} aria-label={t("map.choose", { place: place.name, where: where(place) })} className="absolute top-3 left-3 flex [&[hidden]]:hidden max-w-[calc(100%-5.5rem)] short:max-w-[calc(100%-8.25rem)] items-center gap-2.5 glass rounded-lg px-4 py-2 text-start max-lg:min-h-9 max-lg:gap-1.5 max-lg:px-2.5 max-lg:py-1">
            <span className="max-lg:hidden"><Ball /></span>
            <span className="min-w-0"><b className="block truncate text-xl leading-tight font-semibold max-lg:text-[15px]">{place.name}</b><span className="label block truncate max-lg:hidden">{where(place)}</span></span>
            <svg className="shrink-0 max-lg:size-3" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 9l7 7 7-7" /></svg>
          </button>
          {state === "ready" && !world && !worn && <TourButton key={tour.id} city={city} roaming={walk === "walk"} place={tour.id} stops={tour.stops} aim={aim} onAim={lead} onAgain={() => { progress.again(tour.id, tour.stops ?? []); city.current?.restart(); settled.current = false; setAim(null); setCheer(null); }} onBadge={() => setParty({ id: tour.id, fresh: false })} />}
          {cheer && walk === "walk" && <Cheer {...cheer} next={reading ? undefined : cheer.next} onNext={lead} />}
          <div className={`absolute top-3 right-3 glass grid rounded-lg ${walk === "walk" ? "z-30 max-lg:flex max-lg:max-w-[calc(100%-5rem)] max-lg:flex-wrap" : `z-30 ${folded === false ? "short:grid-cols-2" : ""}`}`}>
            {/* It stays in the corner, so folding and opening happen in the same spot. */}
            <button onClick={() => setFolded(!folded)} aria-expanded={!folded} aria-controls="map-tools" aria-label={t(folded ? "tool.show" : "tool.hide")} title={t(folded ? "tool.show" : "tool.hide")} className={`grid size-11 place-items-center ${walk === "walk" ? "max-lg:order-last" : folded === false ? "short:col-start-2 short:row-start-1" : ""}`}>
              <svg className={folded === false && walk === "walk" ? "max-lg:rotate-90" : ""} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{folded !== false && <path className={folded === null ? "lg:hidden" : ""} d="M4 7h9M19 7h1M4 17h1M11 17h9M13 7a3 3 0 1 0 6 0 3 3 0 1 0-6 0M5 17a3 3 0 1 0 6 0 3 3 0 1 0-6 0" />}{!folded && <path className={folded === null ? "max-lg:hidden" : ""} d="M5 15l7-7 7 7" />}</svg>
            </button>
            {/* Hidden rather than removed, so the music plays on. */}
            <div id="map-tools" className={folded === null ? "contents max-lg:hidden" : folded ? "hidden" : "contents"}>
            <Tool name={t(full ? "tool.leave" : "tool.full")} d={full ? "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" : "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"} onClick={() => fill(!full)} />
            {walk !== "walk" && <>
            <Tool name={t("tool.in")} d="M12 5v14M5 12h14" onClick={() => city.current?.zoom(0.7)} />
            <Tool name={t("tool.out")} d="M5 12h14" onClick={() => city.current?.zoom(1.4)} />
            </>}
            <Music place={id} below={walk === "walk"} />
            <TimeOfDay time={time} onChange={pass} below={walk === "walk"} />
            <Weather sky={sky} onChange={change} below={walk === "walk"} />
            {headset.ready && !walk && !world && state === "ready" && <Tool name={t("walk.vr")} d={VR} onClick={() => setWalk("pick")} />}
            <span ref={setVrSlot} className="contents" />
            </div>
          </div>
        </div>
      </div>
      {burst && <Confetti burst={burst} />}
      {party && <Celebrate place={places.find((p) => p.id === party.id) ?? place} party={party.fresh} onClose={() => setParty(null)} onExplore={() => { setParty(null); show("explore"); }} />}
      {exploring && <Explore places={places} current={place} onPick={go} onNear={near} onAdd={add} onClose={close} />}
    </div>
  );
}
/** The three main choices. Colors come from the globe: ocean, land and city lights. */
const Action = ({ icon, color, onClick, children }: { icon: string; color: string; onClick: () => void; children: React.ReactNode }) => (
  <button onClick={onClick} className={`group flex min-h-14 items-center gap-3.5 rounded-lg px-4 text-start text-lg font-semibold tracking-tight hover:brightness-110 lg:text-[clamp(1rem,4.7cqi,1.125rem)] max-sm:gap-4 max-sm:px-5 ${color}`}>
    <svg className="size-5.5 shrink-0 max-sm:size-6.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={icon} /></svg>
    <span className="min-w-0 flex-1">{children}</span>
    <svg className="size-5 shrink-0 transition-transform group-hover:translate-x-1 rtl:-scale-x-100 rtl:group-hover:-translate-x-1 motion-reduce:transition-none max-sm:size-5.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 12h16M13.5 5.5 20 12l-6.5 6.5" /></svg>
  </button>
);
/** Two choices that share a row. Each says that anyone can do it. */
const Half = ({ icon, color, onClick, children }: { icon: string; color: string; onClick: () => void; children: React.ReactNode }) => {
  const { t } = useText();
  return (
    <button onClick={onClick} className={`flex min-h-24 items-center gap-3.5 rounded-lg px-4 py-2 text-start text-xl leading-tight font-semibold tracking-tight hover:brightness-110 lg:gap-[clamp(.5rem,2.8cqi,1rem)] lg:px-[clamp(.75rem,3.6cqi,1.25rem)] lg:text-[clamp(1rem,5cqi,1.5rem)] max-sm:min-h-18 max-sm:gap-2 max-sm:px-2.5 max-sm:text-[clamp(.95rem,4.5vw,1.125rem)] ${color}`}>
      <svg className="size-8 shrink-0 max-sm:size-5.5 lg:size-[clamp(1.5rem,8cqi,2.5rem)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={icon} /></svg>
      <span className="min-w-0 flex-1"><span className="block wrap-anywhere">{children}</span><span className="mt-0.5 block text-sm leading-tight font-normal tracking-normal sm:text-base lg:text-[clamp(.8rem,3.4cqi,1.0625rem)]">{t("home.anyone")}</span></span>
    </button>
  );
};
const Ball = () => <svg className="shrink-0" width="22" height="22" viewBox="0 0 24 24" aria-hidden><g fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="12" r="9.5" /><path d="M2.5 12h19M12 2.5c3 2.8 4.2 6 4.2 9.5S15 18.700 12 21.5C9 18.700 7.800 15.500 7.800 12S9 5.300 12 2.500Z" /></g></svg>;
const Tool = ({ name, d, onClick }: { name: string; d: string; onClick: () => void }) => (
  <button onClick={onClick} aria-label={name} title={name} className="grid size-11 place-items-center">
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
  </button>
);
