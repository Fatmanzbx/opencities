"use client";
import type { Time } from "opencities/engine";
import type { Key } from "@/lib/language";
import { useText } from "./text";
import { useEffect, useRef, useState } from "react";

export type Sky = "rain" | "snow" | null;
type Choice<T> = { value: T; name: Key; d: string };
const CLOUD = "M7 15.5a4 4 0 0 1-.4-8A5.5 5.5 0 0 1 17.2 8.6 3.5 3.5 0 0 1 17 15.5Z";
const SKIES: Choice<Sky>[] = [
  { value: null, name: "weather.sunny", d: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4" },
  { value: "rain", name: "weather.rainy", d: `${CLOUD}M8.5 18.5l-1 2.5M12.5 18.5l-1 2.5M16.5 18.5l-1 2.5` },
  { value: "snow", name: "weather.snowy", d: `${CLOUD}M8 19v.01M12 19v.01M16 19v.01M10 21.8v.01M14 21.8v.01` },
];
const LOW = "M3 18h18M7 18a5 5 0 0 1 10 0M4.5 12l1.4 1M19.5 12l-1.4 1";
const TIMES: Choice<Time>[] = [
  { value: "sunrise", name: "time.sunrise", d: `${LOW}M12 9.5V3.5M9.5 6L12 3.5 14.5 6` },
  { value: "noon", name: "time.noon", d: "M12 6.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 1.5v2M5.5 10.5h-2M20.5 10.5h-2M7.4 5.9L6 4.5M16.6 5.9L18 4.5M4 20h16" },
  { value: "afternoon", name: "time.afternoon", d: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3.5 2" },
  { value: "sunset", name: "time.sunset", d: `${LOW}M12 3.5v6M9.5 7L12 9.5 14.5 7` },
  { value: "night", name: "time.night", d: "M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" },
];
const Icon = ({ d }: { d: string }) => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;

/** A small button that shows what is chosen now, and opens a short list to change it. */
function Menu<T>({ label, choices, value, onChange, below }: { label: Key; choices: Choice<T>[]; value: T; onChange: (value: T) => void; /** The button is near the top of the screen, so the list opens downward. */ below?: boolean }) {
  const { t } = useText(), [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), now = choices.find((c) => c.value === value)!;
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open]);
  const close = () => { setOpen(false); button.current?.focus({ preventScroll: true }); };
  return (
    // On a short phone the list lines up with the whole group of buttons, so it stays on the map.
    // Escape closes only the list, and doesn't also leave full screen.
    <div ref={box} className="relative short:static" onKeyDown={(e) => { if (open && e.key === "Escape") { e.stopPropagation(); close(); } }}>
      <button ref={button} onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`${t(label)}: ${t(now.name)}`} title={t(label)} className="grid size-11 place-items-center"><Icon d={now.d} /></button>
      {open && (
        <div role="group" aria-label={t(label)} className={`absolute ${below ? "right-0 top-[calc(100%+.5rem)] lg:top-0 lg:right-[calc(100%+.5rem)]" : "bottom-0 right-[calc(100%+.5rem)] short:top-0 short:bottom-auto"} grid w-max overflow-hidden rounded-lg border border-white/15 bg-[#0a0a0a]/90 text-[15px]`}>
          {choices.map((s) => (
            <button key={s.name} onClick={() => { onChange(s.value); close(); }} aria-pressed={s.value === value} className={`flex h-10 items-center gap-2.5 pr-4 pl-3 max-lg:h-11 short:h-10! ${s.value === value ? "bg-[#f3c56b]! text-black" : ""}`}><Icon d={s.d} />{t(s.name)}</button>
          ))}
        </div>
      )}
    </div>
  );
}

export const Weather = ({ sky, onChange, below }: { sky: Sky; onChange: (sky: Sky) => void; below?: boolean }) => <Menu label="weather" choices={SKIES} value={sky} onChange={onChange} below={below} />;
export const TimeOfDay = ({ time, onChange, below }: { time: Time; onChange: (time: Time) => void; below?: boolean }) => <Menu label="time" choices={TIMES} value={time} onChange={onChange} below={below} />;
