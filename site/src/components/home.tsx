"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type CityView, mountCity, type Picked } from "opencities/engine";
import { type Listed, TAGLINE } from "@/lib/brand";
import { Footer, Header } from "./header";
import { AddPanel, PickedPanel, UsePanel } from "./panels";

type Panel = "home" | "add" | "use" | "picked";
const LEGEND = [["#ff7a3d", "Nothing known"], ["#ffc93c", "Little known"], ["#5aa9ff", "Several facts"], ["#2fbf71", "Checked"]];

export function Home({ places, first, building }: { places: Listed[]; first: string; building?: string }) {
  const [id, setId] = useState(first), [panel, setPanel] = useState<Panel>("home"), [picked, setPicked] = useState<Picked | null>(null);
  const [help, setHelp] = useState(false), [query, setQuery] = useState(""), [state, setState] = useState<"loading" | "ready" | string>("loading");
  const box = useRef<HTMLDivElement>(null), side = useRef<HTMLDivElement>(null), city = useRef<CityView | null>(null), wanted = useRef(building), helping = useRef(false);
  const place = places.find((p) => p.id === id)!;

  useEffect(() => {
    const remove = mountCity(box.current!, {
      place: id, base: "/places",
      onReady: (c) => { city.current = c; setState("ready"); c.needsHelp(helping.current); if (wanted.current) { c.select(wanted.current); wanted.current = undefined; } },
      onError: (e) => setState(e.message),
      onPick: (p) => { setPicked(p); setPanel((was) => (p ? "picked" : was === "picked" ? "home" : was)); if (p) side.current?.scrollTo(0, 0); },
    });
    return () => { city.current = null; remove(); };
  }, [id]);

  const url = useCallback((next: string) => history.replaceState(null, "", next === places[0].id ? "/" : `/?place=${next}`), [places]);
  const go = (next: string) => { if (next === id) return; setState("loading"); setPicked(null); setPanel("home"); setId(next); url(next); };
  const back = () => { setPanel("home"); if (picked) city.current?.select(null); };
  const found = useMemo(() => { const q = query.trim().toLowerCase(); return places.filter((p) => `${p.name} ${p.region} ${p.country}`.toLowerCase().includes(q)); }, [places, query]);

  return (
    <div className="flex h-dvh flex-col">
      <Header />
      <div className="flex min-h-0 flex-1 flex-col-reverse lg:flex-row">
        <main ref={side} className="min-h-0 flex-1 overflow-y-auto p-5 lg:w-[430px] lg:flex-none lg:p-6">
          <div className="mx-auto grid max-w-xl gap-5">
            {panel !== "home" && <button onClick={back} className="-ml-2 min-h-11 justify-self-start rounded-lg px-2 font-bold text-link">← Back to {place.name}</button>}
            {panel === "home" && (
              <>
                <h1 className="text-4xl leading-[1.1] font-extrabold tracking-tight">{TAGLINE}</h1>
                <p className="text-lg"><b className="font-extrabold">100% open source.</b> A 3D map of real cities and national parks that anyone can build with their own AI and use free in any project.</p>
                <div className="grid gap-3">
                  <button onClick={() => setPanel("add")} className="min-h-14 rounded-xl bg-hat px-5 text-xl font-extrabold text-navy hover:brightness-95">Add to the map</button>
                  <button onClick={() => setPanel("use")} className="min-h-14 rounded-xl bg-sky px-5 text-xl font-extrabold text-navy hover:brightness-105">Use this in my project</button>
                </div>
                <section className="grid gap-2" aria-label="Places">
                  {places.length > 6 && <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a place" aria-label="Find a place" className="min-h-12 rounded-xl border-2 border-line bg-page px-4 placeholder:text-muted" />}
                  {found.map((p) => (
                    <button key={p.id} aria-pressed={p.id === id} onClick={() => go(p.id)} className={`flex min-h-14 items-center justify-between gap-3 rounded-xl border-2 px-4 py-2 text-left ${p.id === id ? "border-sky bg-surface" : "border-transparent bg-surface hover:border-line"}`}>
                      <span className="text-lg leading-tight font-extrabold">{p.name}</span>
                      <span className="text-right text-base leading-tight text-muted">{p.status === "draft" ? "Draft" : p.buildings ? `${p.buildings.toLocaleString("en-US")} buildings` : ""}</span>
                    </button>
                  ))}
                  {!found.length && <p>Not here yet. <button onClick={() => setPanel("add")} className="font-bold text-link underline">Add it</button></p>}
                </section>
                <p className="text-muted">Click any building to see what we know about it, or to improve it.</p>
              </>
            )}
            {panel === "add" && <AddPanel key={id} place={place} />}
            {panel === "use" && <UsePanel place={place} />}
            {panel === "picked" && picked && <PickedPanel picked={picked} place={place} />}
            <Footer />
          </div>
        </main>
        <div className="relative h-[42dvh] shrink-0 bg-[#9dbfd6] lg:h-auto lg:flex-1">
          <div ref={box} className="absolute inset-0" />
          {state !== "ready" && <p role="status" className="absolute inset-x-6 top-1/2 text-center text-xl font-extrabold text-navy">{state === "loading" ? `Loading ${place.name}...` : state}</p>}
          <div className="absolute top-3 left-3 grid justify-items-start gap-2">
            <button aria-pressed={help} onClick={() => { helping.current = !help; setHelp(!help); city.current?.needsHelp(!help); }} className={`min-h-11 rounded-xl px-4 font-extrabold shadow-lg ${help ? "bg-hat text-navy" : "bg-navy/90 text-white"}`}>What needs help</button>
            {help && <ul className="grid gap-1 rounded-xl bg-navy/90 px-4 py-3 text-base text-white">{LEGEND.map(([c, t]) => <li key={t} className="flex items-center gap-2.5"><i className="size-3.5 rounded-sm" style={{ background: c }} />{t}</li>)}</ul>}
          </div>
          <div className="absolute top-3 right-3 grid overflow-hidden rounded-xl bg-navy/90 text-white">
            <Tool name="Zoom in" d="M12 5v14M5 12h14" onClick={() => city.current?.zoom(0.7)} />
            <Tool name="Zoom out" d="M5 12h14" onClick={() => city.current?.zoom(1.4)} />
            <Tool name="Turn" d="M20 12a8 8 0 1 1-2.5-5.8M20 3v5h-5" onClick={() => city.current?.turn()} wide />
            <Tool name="Tilt" d="M4 17l8 4 8-4M4 12l8 4 8-4-8-4z" onClick={() => city.current?.tilt()} wide />
            <Tool name="Back to the start" d="M4 11l8-7 8 7M6 10v9h12v-9" onClick={() => city.current?.reset()} />
          </div>
        </div>
      </div>
    </div>
  );
}
const Tool = ({ name, d, onClick, wide }: { name: string; d: string; onClick: () => void; wide?: boolean }) => (
  <button onClick={onClick} aria-label={name} title={name} className={`size-11 place-items-center hover:bg-white/15 ${wide ? "hidden sm:grid" : "grid"}`}>
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
  </button>
);
