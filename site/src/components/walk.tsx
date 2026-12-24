"use client";
import { type RefObject, useEffect, useRef, useState } from "react";
import type { CityView } from "opencities/engine";
import { useText } from "./text";

const KEY = "opencities-avatar", FOLDER = "/avatars";
const PEOPLE = ["a", "b", "c", "d", "e", "f", "g", "h", "i"], OUTFITS = ["hoodie", "hero", "aviator", "astronaut"] as const;
type Outfit = (typeof OUTFITS)[number];
/** People come in the hoodie, so only the other outfits are named. */
const nameOf = (person: string, outfit: Outfit) => (outfit === "hoodie" ? person : `${person}+${outfit}`);
const look = (person: string, outfit: Outfit) => `${FOLDER}/looks/${nameOf(person, outfit).replace("+", "-")}.webp`;
type Walker = Awaited<ReturnType<CityView["explore"]>>;
const KEYS: Record<string, string> = { KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down", KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right", ShiftLeft: "fast", ShiftRight: "fast", Space: "glide" };

/** The way in: the largest button on the page, with the people you can be standing on it. */
export const WalkButton = ({ place, onClick }: { place: string; onClick: () => void }) => {
  const { t } = useText();
  return (
    <button onClick={onClick} className="group relative flex h-30 items-center overflow-hidden rounded-lg bg-linear-to-b from-[#7fb2dc] to-[#f6dcc0] pl-5 text-left text-black hover:brightness-105 max-sm:h-27 max-sm:pl-4">
      <span className="relative z-10 min-w-0 flex-1 text-[clamp(1.25rem,6.6cqi,1.7rem)] leading-[1.12] font-bold tracking-tight text-balance">{t("walk.in", { place })}</span>
      <img src={`${FOLDER}/looks/crew.webp`} alt="" className="h-[94%] w-auto shrink-0 self-end transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none origin-bottom" />
    </button>
  );
};

/** Choosing a person and an outfit, then walking around the city as them. */
export function Walk({ city, ready, step, onStep }: { city: RefObject<CityView | null>; ready: boolean; step: "pick" | "walk"; onStep: (to: "walk" | null) => void }) {
  const { t } = useText(), [person, setPerson] = useState("a"), [outfit, setOutfit] = useState<Outfit>("hoodie"), [state, setState] = useState<"idle" | "loading" | "failed">("idle"), [help, setHelp] = useState(true);
  const [big, setBig] = useState(false), bigNow = useRef(big);
  bigNow.current = big;
  const me = useRef<Walker | null>(null), area = useRef<HTMLDivElement>(null), first = useRef<HTMLButtonElement>(null), done = useRef(onStep);
  done.current = onStep;
  useEffect(() => {
    try { const [p, o] = (localStorage.getItem(KEY) ?? "").split("+"); if (PEOPLE.includes(p)) setPerson(p); setOutfit(OUTFITS.find((x) => x === o) ?? "hoodie"); } catch { /* storage is blocked */ }
    const held = city.current;
    return () => { me.current = null; held?.leave(); };
  }, [city]);

  useEffect(() => { if (ready && step === "pick") first.current?.focus({ preventScroll: true }); }, [ready, step]);

  const start = async () => {
    const a = nameOf(person, outfit);
    setState("loading");
    try { localStorage.setItem(KEY, a); } catch { /* storage is blocked */ }
    try {
      const walker = await city.current?.explore(FOLDER, a);
      if (!walker) return setState("failed");
      me.current = walker;
      done.current("walk");
    } catch { setState("failed"); }
  };

  useEffect(() => {
    const leave = (e: KeyboardEvent) => { if (e.key !== "Escape") return; if (bigNow.current) setBig(false); else done.current(null); };
    addEventListener("keydown", leave);
    if (step !== "walk") return () => removeEventListener("keydown", leave);
    area.current?.focus({ preventScroll: true });
    // Phones have no key to press, so their hint goes away by itself.
    const fade = matchMedia("(pointer: coarse)").matches ? setTimeout(() => setHelp(false), 9000) : 0;
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // Space still presses a button someone has moved to.
      if (e.code === "Space" && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); if (!e.repeat) me.current?.jump(); }
      else if (e.code === "Space") return;
      if (KEYS[e.code]) { e.preventDefault(); me.current?.held.add(KEYS[e.code]); if (e.code !== "Space") setHelp(false); }
    };
    const up = (e: KeyboardEvent) => { if (KEYS[e.code]) me.current?.held.delete(KEYS[e.code]); }, stop = () => me.current?.held.clear();
    addEventListener("keydown", down); addEventListener("keyup", up); addEventListener("blur", stop);
    return () => { clearTimeout(fade); removeEventListener("keydown", leave); removeEventListener("keydown", down); removeEventListener("keyup", up); removeEventListener("blur", stop); };
  }, [step]);

  const from = useRef<{ id: number; x: number; y: number } | null>(null);
  if (step === "pick") return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/45 p-4" onPointerDown={(e) => { if (e.target === e.currentTarget) onStep(null); }}>
    <div role="dialog" aria-modal="true" aria-label={t("walk.pick")} className="w-full max-w-md rounded-xl border border-white/15 bg-[#0a0a0a]/95 p-4 text-white shadow-2xl">
      <div className="mb-3 flex items-center justify-between gap-2"><h2 className="text-2xl">{t("walk.pick")}</h2>
        <button onClick={() => onStep(null)} aria-label={t("walk.close")} className="-my-1.5 -mr-1.5 grid size-11 place-items-center"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg></button></div>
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
      <button disabled={!ready || state === "loading"} onClick={start} className="mt-3 min-h-12 w-full rounded-lg bg-[#f3c56b] text-lg font-semibold text-black hover:brightness-105 disabled:opacity-60">{t("walk.start")}</button>
      {(state !== "idle" || !ready) && <p role="status" className="mt-3 text-[15px]">{t(state === "failed" ? "walk.failed" : "walk.loading")}</p>}
    </div>
    </div>
  );
  return (
    <>
      <div ref={area} tabIndex={-1} role="application" aria-label={t("walk.keys")} className="absolute inset-0 cursor-grab touch-none outline-none active:cursor-grabbing"
        onPointerDown={(e) => { if (from.current) return; from.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { const f = from.current; if (f?.id !== e.pointerId) return; me.current?.look(e.clientX - f.x, e.clientY - f.y); f.x = e.clientX; f.y = e.clientY; }}
        onPointerUp={(e) => { if (from.current?.id === e.pointerId) from.current = null; }} onPointerCancel={() => { from.current = null; }} />
      <button onClick={() => onStep(null)} className="absolute top-3 left-3 min-h-11 glass rounded-lg px-4 text-[15px] font-medium">← {t("walk.leave")}</button>
      {help && <p role="note" className="pointer-events-none absolute inset-x-3 bottom-12 mx-auto w-fit max-w-[calc(100%-36rem)] glass rounded-lg px-4 py-2 text-center text-[15px] pointer-coarse:hidden">{t("walk.keys")}</p>}
      {help && !big && <p role="note" className="pointer-events-none absolute inset-x-6 bottom-56 mx-auto hidden w-fit glass rounded-lg px-4 py-2 text-center text-[15px] pointer-coarse:block">{t("walk.touch")}</p>}
      <SmallMap city={city} big={big} onBig={(to) => { setBig(to); if (!to) area.current?.focus({ preventScroll: true }); }} />
      {!big && <Stick onMove={(x, y) => me.current?.push(x, y)} />}
      <button onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); me.current?.jump(); me.current?.held.add("glide"); }} onPointerUp={() => me.current?.held.delete("glide")} onPointerCancel={() => me.current?.held.delete("glide")} onContextMenu={(e) => e.preventDefault()} aria-label={t("walk.jump")} className="absolute right-5 bottom-16 hidden size-16 touch-none place-items-center glass rounded-full select-none pointer-coarse:grid"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 19V5M5.500 11.500 12 5l6.500 6.500" /></svg></button>
    </>
  );
}

/** Where you are, in the corner. Choosing a street goes there, and a larger map reaches the whole city. */
function SmallMap({ city, big, onBig }: { city: RefObject<CityView | null>; big: boolean; onBig: (to: boolean) => void }) {
  const { t } = useText(), canvas = useRef<HTMLCanvasElement>(null), map = useRef<Awaited<ReturnType<CityView["map"]>>>(null), change = useRef(onBig), size = useRef(big);
  change.current = onBig;
  useEffect(() => {
    let gone = false;
    city.current?.map(canvas.current!, () => { if (size.current) change.current(false); }).then((m) => { if (gone) m?.remove(); else map.current = m; });
    return () => { gone = true; map.current?.remove(); map.current = null; };
  }, [city]);
  useEffect(() => { if (size.current === big) return; size.current = big; map.current?.big(big); }, [big]);
  const tool = "grid size-11 place-items-center", icon = (d: string) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
  return (
    <section aria-label={t("walk.map")} className={`absolute z-20 overflow-hidden rounded-lg border-2 border-white shadow-lg ${big ? "inset-3 lg:inset-10" : "top-17 left-3 h-32 w-36 lg:top-auto lg:bottom-10 lg:h-48 lg:w-64"}`}>
      <canvas ref={canvas} className="block size-full cursor-pointer" />
      {big && <p className="pointer-events-none absolute top-2 left-2 glass rounded-lg px-3.5 py-2 text-[15px]">{t("walk.map")}</p>}
      <div className={`absolute glass grid ${big ? "top-2 right-2 rounded-lg" : "top-0 right-0 rounded-bl-lg"}`}>
        <button onClick={() => onBig(!big)} aria-label={t(big ? "walk.smaller" : "walk.bigger")} title={t(big ? "walk.smaller" : "walk.bigger")} className={tool}>{icon(big ? "M6 6l12 12M18 6 6 18" : "M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7")}</button>
        {big && <><button onClick={() => map.current?.zoom(0.6)} aria-label={t("tool.in")} className={tool}>{icon("M12 5v14M5 12h14")}</button><button onClick={() => map.current?.zoom(1.6)} aria-label={t("tool.out")} className={tool}>{icon("M5 12h14")}</button></>}
      </div>
    </section>
  );
}

/** A thumb stick for phones. Pushed all the way, it runs. */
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
