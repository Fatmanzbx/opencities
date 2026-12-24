"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { type CityView, mountCity, type Picked } from "opencities/engine";
import { type Latest, type Listed, TAGLINE, where } from "@/lib/brand";
import { PlaceCard } from "./card";
import { Footer, Header } from "./header";
import { AddPanel, HelpPanel, PickedPanel, UsePanel } from "./panels";
import { Search } from "./search";

const Explore = dynamic(() => import("./explore").then((m) => m.Explore), { ssr: false });
type Panel = "home" | "add" | "use" | "help" | "picked";

export function Home({ places, id, building, latest, onPlace }: { places: Listed[]; id: string; building?: string; latest: Latest | null; onPlace: (id: string, building?: string) => void }) {
  const [panel, setPanel] = useState<Panel>("home"), [picked, setPicked] = useState<Picked | null>(null), [exploring, setExploring] = useState(false), [subject, setSubject] = useState("");
  const [state, setState] = useState<"loading" | "ready" | string>("loading");
  const box = useRef<HTMLDivElement>(null), side = useRef<HTMLDivElement>(null), city = useRef<CityView | null>(null), wanted = useRef(building), helping = useRef(false), changed = useRef(onPlace);
  const [full, setFull] = useState(false);
  const place = places.find((p) => p.id === id)!;

  // The map fills the page, and the whole screen where the browser allows it. iPhones only allow the first.
  const fill = (on: boolean) => {
    setFull(on);
    if (on) document.documentElement.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  };
  useEffect(() => {
    if (!full) return;
    const left = () => { if (!document.fullscreenElement) setFull(false); }, key = (e: KeyboardEvent) => { if (e.key === "Escape") setFull(false); };
    document.addEventListener("fullscreenchange", left);
    addEventListener("keydown", key);
    return () => { document.removeEventListener("fullscreenchange", left); removeEventListener("keydown", key); };
  }, [full]);
  changed.current = onPlace;

  useEffect(() => {
    setState("loading");
    const remove = mountCity(box.current!, {
      place: id, base: "/places",
      onReady: (c) => { city.current = c; setState("ready"); c.needsHelp(helping.current); if (wanted.current) { c.select(wanted.current); wanted.current = undefined; } },
      onError: (e) => setState(e.message),
      onPick: (p) => {
        setPicked(p);
        setPanel((was) => (p ? "picked" : was === "picked" ? "home" : was));
        changed.current(id, p?.type === "building" ? p.id : undefined);
        if (p) side.current?.scrollTo(0, 0);
      },
    });
    return () => { city.current = null; remove(); };
  }, [id]);

  const show = useCallback((next: Panel) => {
    if (next !== "picked") city.current?.select(null);
    helping.current = next === "help";
    city.current?.needsHelp(helping.current);
    setPanel(next);
    side.current?.scrollTo(0, 0);
  }, []);
  const go = useCallback((p: Listed) => {
    setExploring(false);
    show("home");
    if (p.id !== id) { setPicked(null); onPlace(p.id); }
  }, [id, onPlace, show]);
  const add = useCallback((name: string) => { setExploring(false); setSubject(name); show("add"); }, [show]);
  const close = useCallback(() => setExploring(false), []);
  const buildings = useCallback(() => city.current?.facts ?? {}, []);
  const select = useCallback((b: string) => city.current?.select(b), []);
  const cards = useMemo(() => places.filter((p) => p.id !== id).slice(0, 4), [places, id]);
  // Over the map they are dark glass. In the phone's panel they follow the page.
  const quiet = "min-h-12 rounded-lg px-5 font-medium max-lg:border max-lg:border-line max-lg:hover:border-ink lg:glass aria-pressed:border-white max-lg:aria-pressed:border-ink";
  const actions = (
    <>
      <button onClick={() => { setSubject(""); show("add"); }} className="min-h-12 rounded-lg bg-ink px-5 font-medium text-page hover:opacity-85 lg:bg-white lg:text-black lg:hover:bg-[#e6e6e6] lg:hover:opacity-100">Add to the map</button>
      <button onClick={() => show("use")} className={quiet}>Use in my project</button>
      <button onClick={() => show(panel === "help" ? "home" : "help")} aria-pressed={panel === "help"} className={quiet}>Help fix</button>
    </>
  );
  const find = (className: string) => <Search className={className} places={places} place={place} buildings={buildings} onPlace={go} onBuilding={select} onAdd={add} />;

  return (
    <div className="flex h-dvh flex-col">
      {!full && <Header middle={find("mx-auto hidden w-full max-w-lg md:block")} />}
      {!full && <div className="border-b border-line px-4 py-2.5 md:hidden">{find("")}</div>}
      <div className="flex min-h-0 flex-1 flex-col-reverse lg:flex-row">
        <main ref={side} hidden={full} className="min-h-0 flex-1 overflow-y-auto p-4 [scrollbar-width:thin] sm:p-5 lg:w-[430px] lg:border-r lg:border-line lg:flex-none">
          <div className="mx-auto grid max-w-xl gap-4">
            {panel !== "home" && <button onClick={() => show("home")} className="-my-1 -ml-2 min-h-11 justify-self-start rounded-lg px-2 font-medium text-link">← Back to {place.name}</button>}
            {panel === "home" && (
              <>
                <h1 className="text-[3.1rem] leading-[0.98]">{TAGLINE}</h1>
                <div className="grid gap-1.5">
                  <p className="label">100% open source</p>
                  <p className="text-[1.3rem] leading-snug font-bold max-sm:text-[1.12rem] tracking-tight">Anyone can contribute.<br />Anyone can use it in their own project.</p>
                </div>
                <div className="grid grid-cols-2 gap-2.5 *:px-2 *:first:col-span-2 lg:hidden">{actions}</div>
                <div className="grid grid-cols-2 gap-3">{cards.map((p) => <PlaceCard key={p.id} place={p} onPick={go} />)}</div>
                <button onClick={() => setExploring(true)} className="flex min-h-13 items-center justify-center gap-2.5 rounded-lg border border-line px-5 font-semibold hover:border-ink hover:bg-surface"><Ball />Explore all {places.length} places</button>
                {latest && (
                  <button onClick={() => { if (latest.place === id) select(latest.id); else { wanted.current = latest.id; onPlace(latest.place, latest.id); } }} className="grid gap-0.5 border-t border-line pt-3 text-left hover:[&_b]:underline">
                    <span className="label text-muted">Just added</span>
                    <span><b className="font-semibold">{latest.name}</b>, {places.find((p) => p.id === latest.place)?.name}</span>
                  </button>
                )}
              </>
            )}
            {panel === "add" && <AddPanel key={id + subject} place={place} first={subject} />}
            {panel === "use" && <UsePanel place={place} />}
            {panel === "help" && <HelpPanel place={place} city={state === "ready" ? city.current : null} onPick={(b) => { helping.current = false; city.current?.needsHelp(false); select(b); }} />}
            {panel === "picked" && picked && <PickedPanel picked={picked} place={place} />}
            <Footer />
          </div>
        </main>
        <div className={`relative bg-[#0a0a0a] ${full ? "flex-1" : "h-[36dvh] shrink-0 lg:h-auto lg:flex-1"} ${exploring ? "invisible" : ""}`}>
          {/* Hidden while exploring, so only one 3D view runs at a time. */}
          <div ref={box} className={exploring ? "hidden" : "absolute inset-0"} />
          {state !== "ready" && <p role="status" className="absolute inset-x-6 top-1/2 label text-center text-white">{state === "loading" ? `Loading ${place.name}...` : state}</p>}
          <button onClick={() => setExploring(true)} aria-label={`${place.name}, ${where(place)}. Choose another place`} className="absolute top-3 left-3 flex max-w-[calc(100%-5.5rem)] items-center gap-2.5 glass rounded-lg px-4 py-2 text-left">
            <Ball />
            <span className="min-w-0"><b className="block truncate text-xl leading-tight font-semibold">{place.name}</b><span className="label block truncate">{where(place)}{place.status === "draft" ? ", draft" : ""}</span></span>
            <svg className="shrink-0" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 9l7 7 7-7" /></svg>
          </button>
          <div className={`absolute bottom-10 left-1/2 hidden -translate-x-1/2 gap-2 whitespace-nowrap ${full ? "" : "lg:flex"}`}>{actions}</div>
          <div className="absolute top-3 right-3 glass grid overflow-hidden rounded-lg">
            <Tool name={full ? "Leave full screen" : "Full screen"} d={full ? "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" : "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"} onClick={() => fill(!full)} />
            <Tool name="Zoom in" d="M12 5v14M5 12h14" onClick={() => city.current?.zoom(0.7)} />
            <Tool name="Zoom out" d="M5 12h14" onClick={() => city.current?.zoom(1.4)} />
            <Tool name="Turn" d="M20 12a8 8 0 1 1-2.5-5.8M20 3v5h-5" onClick={() => city.current?.turn()} wide />
            <Tool name="Tilt" d="M4 17l8 4 8-4M4 12l8 4 8-4-8-4z" onClick={() => city.current?.tilt()} wide />
            <Tool name="Back to the start" d="M4 11l8-7 8 7M6 10v9h12v-9" onClick={() => city.current?.reset()} />
          </div>
        </div>
      </div>
      {exploring && <Explore places={places} current={place} onPick={go} onAdd={add} onClose={close} />}
    </div>
  );
}
const Ball = () => <svg className="shrink-0" width="22" height="22" viewBox="0 0 24 24" aria-hidden><g fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="12" r="9.5" /><path d="M2.5 12h19M12 2.5c3 2.8 4.2 6 4.2 9.5S15 18.700 12 21.5C9 18.700 7.800 15.500 7.800 12S9 5.300 12 2.500Z" /></g></svg>;
const Tool = ({ name, d, onClick, wide }: { name: string; d: string; onClick: () => void; wide?: boolean }) => (
  <button onClick={onClick} aria-label={name} title={name} className={`size-11 place-items-center  ${wide ? "hidden sm:grid" : "grid"}`}>
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
  </button>
);
