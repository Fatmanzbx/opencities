"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { type CityView, mountCity, type Picked } from "opencities/engine";
import { type Listed, TAGLINE, where } from "@/lib/brand";
import { Divider, WIDTH } from "./divider";
import { Footer, Header } from "./header";
import { ContributePanel, PickedPanel, UsePanel } from "./panels";
import { Search } from "./search";
import { Handle, type Height, HEIGHTS } from "./sheet";

const Explore = dynamic(() => import("./explore").then((m) => m.Explore), { ssr: false });
type Panel = "home" | "add" | "use" | "picked";

export function Home({ places, id, building, onPlace }: { places: Listed[]; id: string; building?: string; onPlace: (id: string, building?: string) => void }) {
  const [panel, setPanel] = useState<Panel>("home"), [picked, setPicked] = useState<Picked | null>(null), [exploring, setExploring] = useState(false), [subject, setSubject] = useState("");
  const [state, setState] = useState<"loading" | "ready" | string>("loading");
  const box = useRef<HTMLDivElement>(null), side = useRef<HTMLDivElement>(null), city = useRef<CityView | null>(null), wanted = useRef(building), changed = useRef(onPlace);
  const [full, setFull] = useState(false), [height, setHeight] = useState<Height>("open"), [rising, setRising] = useState(false), [width, setWidth] = useState(WIDTH), [open, setOpen] = useState(true);
  const settle = useCallback((h: Height) => setHeight((was) => { setRising(was === "closed" && h !== "closed"); return h; }), []);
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
      onReady: (c) => { city.current = c; setState("ready"); if (wanted.current) { c.select(wanted.current); wanted.current = undefined; } },
      onError: (e) => setState(e.message),
      onPick: (p) => {
        setPicked(p);
        setPanel((was) => (p ? "picked" : was === "picked" ? "home" : was));
        changed.current(id, p?.type === "building" ? p.id : undefined);
        if (p) { side.current?.scrollTo(0, 0); setHeight((h) => (h === "closed" ? "open" : h)); setOpen(true); }
      },
    });
    return () => { city.current = null; remove(); };
  }, [id]);

  const show = useCallback((next: Panel) => {
    if (next !== "picked") city.current?.select(null);
    setPanel(next);
    // Going to another city leaves a closed panel closed.
    if (next !== "home") { setHeight((h) => (h === "closed" ? "open" : h)); setOpen(true); }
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
  const find = (className: string) => <Search className={className} places={places} place={place} buildings={buildings} onPlace={go} onBuilding={select} onAdd={add} />;

  return (
    <div className="flex h-dvh flex-col">
      {!full && (
        <Header middle={<>
          {find("mx-auto hidden w-full max-w-lg md:block")}
          <button onClick={() => setExploring(true)} aria-label="Search places" className="-mr-2 ml-auto grid size-11 place-items-center md:hidden"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 21 21" /></svg></button>
        </>} />
      )}
      <div className="relative flex min-h-0 flex-1 flex-row" style={{ "--side": `${width}px`, "--panel": HEIGHTS[height], "--map": full ? "0px" : HEIGHTS[height === "tall" ? "open" : height] } as React.CSSProperties}>
        <div hidden={full} className={`z-10 flex-col bg-page max-lg:absolute max-lg:inset-x-0 max-lg:bottom-0 max-lg:h-(--panel) max-lg:border-t max-lg:border-line max-lg:transition-[height] max-lg:duration-250 motion-reduce:transition-none lg:w-(--side) lg:flex-none lg:border-r lg:border-line ${full ? "" : open ? "flex" : "flex lg:hidden"}`}>
        <Handle title={panel === "home" ? TAGLINE : panel === "picked" ? (picked?.type === "business" ? picked.business.name : picked?.edit?.name ?? picked?.facts.name ?? "Unnamed building") : panel === "add" ? "Contribute to the map" : "Use in my project"} height={height} onHeight={settle} />
        <main ref={side} className={`min-h-0 flex-1 overflow-y-auto ${height === "closed" ? "max-lg:invisible" : ""} px-4 pt-1 pb-4 [scrollbar-width:thin] sm:px-5 sm:pb-5 lg:pt-5`}>
          <div className="@container mx-auto grid max-w-xl gap-4 max-sm:gap-3">
            {panel !== "home" && <button onClick={() => show("home")} className="-my-1 -ml-2 min-h-11 justify-self-start rounded-lg px-2 font-medium text-link">← Back to {place.name}</button>}
            {panel === "home" && (
              <>
                <h1 className="text-[3.1rem] leading-[0.98] lg:text-[clamp(2.3rem,12.6cqi,4.2rem)] max-sm:text-[clamp(1.4rem,7.2vw,2rem)]">{TAGLINE}</h1>
                <div className="grid gap-1.5">
                  <p className="label">100% open source</p>
                  <p className="text-[1.3rem] leading-snug font-bold lg:text-[clamp(1rem,5.3cqi,1.6rem)] max-sm:text-[1.12rem] tracking-tight">Anyone can contribute.<br />Anyone can use it in their own project.</p>
                </div>
                <div className="grid gap-2.5 pt-1 max-sm:pt-0">
                  <Action icon="M4 20V9l6-3.5V20M10 20v-9h6v9M2.5 20h15M19 3v6M16 6h6" color="bg-[#0b5cad] text-white" onClick={() => { setSubject(""); show("add"); }}>Contribute to the map</Action>
                  <Action icon="M8 6.5 2.5 12 8 17.5M16 6.5l5.5 5.5-5.5 5.5M13.5 4.5l-3 15" color="bg-[#1d6b4c] text-white" onClick={() => show("use")}>Use in my project</Action>
                  <Action icon="M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19ZM2.5 12h19M12 2.5c2.8 2.6 4.2 5.8 4.2 9.5s-1.4 6.9-4.2 9.5c-2.8-2.6-4.2-5.8-4.2-9.5s1.4-6.9 4.2-9.5Z" color="bg-[#f3c56b] text-black" onClick={() => setExploring(true)}>Explore other cities</Action>
                </div>
              </>
            )}
            {panel === "add" && <ContributePanel place={place} subject={subject} />}
            {panel === "use" && <UsePanel place={place} />}
            {panel === "picked" && picked && <PickedPanel picked={picked} place={place} />}
            {panel === "home" && <Footer />}
          </div>
        </main>
        </div>
        {!full && <Divider width={width} open={open} onWidth={setWidth} onOpen={setOpen} />}
        <div className={`relative bg-[#0a0a0a] max-lg:absolute max-lg:inset-x-0 max-lg:top-0 max-lg:bottom-(--map) lg:flex-1 ${rising ? "max-lg:[transition:bottom_0s_.25s]" : ""} ${exploring ? "invisible" : ""}`}>
          {/* Hidden while exploring, so only one 3D view runs at a time. */}
          <div ref={box} className={exploring ? "hidden" : "absolute inset-0"} />
          {state !== "ready" && <p role="status" className="absolute inset-x-6 top-1/2 label text-center text-white">{state === "loading" ? `Loading ${place.name}...` : state}</p>}
          <button onClick={() => setExploring(true)} aria-label={`${place.name}, ${where(place)}. Choose another place`} className="absolute top-3 left-3 flex max-w-[calc(100%-5.5rem)] items-center gap-2.5 glass rounded-lg px-4 py-2 text-left max-lg:min-h-9 max-lg:gap-1.5 max-lg:px-2.5 max-lg:py-1">
            <span className="max-lg:hidden"><Ball /></span>
            <span className="min-w-0"><b className="block truncate text-xl leading-tight font-semibold max-lg:text-[15px]">{place.name}</b><span className="label block truncate max-lg:hidden">{where(place)}{place.status === "draft" ? ", draft" : ""}</span></span>
            <svg className="shrink-0 max-lg:size-3" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 9l7 7 7-7" /></svg>
          </button>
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
/** The three main choices. Colors come from the globe: ocean, land and city lights. */
const Action = ({ icon, color, onClick, children }: { icon: string; color: string; onClick: () => void; children: React.ReactNode }) => (
  <button onClick={onClick} className={`group flex min-h-18 items-center gap-4 rounded-lg px-5 text-left text-xl font-semibold tracking-tight hover:brightness-110 lg:text-[clamp(1rem,5.1cqi,1.25rem)] max-sm:min-h-14 max-sm:text-lg ${color}`}>
    <svg className="shrink-0" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={icon} /></svg>
    <span className="min-w-0 flex-1">{children}</span>
    <svg className="shrink-0 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 12h16M13.5 5.5 20 12l-6.5 6.5" /></svg>
  </button>
);
const Ball = () => <svg className="shrink-0" width="22" height="22" viewBox="0 0 24 24" aria-hidden><g fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="12" r="9.5" /><path d="M2.5 12h19M12 2.5c3 2.8 4.2 6 4.2 9.5S15 18.700 12 21.5C9 18.700 7.800 15.500 7.800 12S9 5.300 12 2.500Z" /></g></svg>;
const Tool = ({ name, d, onClick, wide }: { name: string; d: string; onClick: () => void; wide?: boolean }) => (
  <button onClick={onClick} aria-label={name} title={name} className={`size-11 place-items-center  ${wide ? "hidden sm:grid" : "grid"}`}>
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
  </button>
);
