"use client";
import { useEffect, useRef, useState } from "react";

export type Sky = "rain" | "snow" | null;
const CLOUD = "M7 15.5a4 4 0 0 1-.4-8A5.5 5.5 0 0 1 17.2 8.6 3.5 3.5 0 0 1 17 15.5Z";
const SKIES: { sky: Sky; name: string; d: string }[] = [
  { sky: null, name: "Sunny", d: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4" },
  { sky: "rain", name: "Rainy", d: `${CLOUD}M8.5 18.5l-1 2.5M12.5 18.5l-1 2.5M16.5 18.5l-1 2.5` },
  { sky: "snow", name: "Snowy", d: `${CLOUD}M8 19v.01M12 19v.01M16 19v.01M10 21.8v.01M14 21.8v.01` },
];
const Icon = ({ d }: { d: string }) => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;

/** A small button that shows the weather now, and opens a short list to change it. */
export function Weather({ sky, onChange }: { sky: Sky; onChange: (sky: Sky) => void }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), now = SKIES.find((s) => s.sky === sky)!;
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open]);
  const close = () => { setOpen(false); button.current?.focus({ preventScroll: true }); };
  return (
    // Escape closes only the list, and doesn't also leave full screen.
    <div ref={box} className="relative" onKeyDown={(e) => { if (open && e.key === "Escape") { e.stopPropagation(); close(); } }}>
      <button ref={button} onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`Weather: ${now.name}`} title="Weather" className="grid size-11 place-items-center"><Icon d={now.d} /></button>
      {open && (
        <div role="group" aria-label="Weather" className="absolute bottom-0 right-[calc(100%+.5rem)] grid overflow-hidden rounded-lg border border-white/15 bg-[#0a0a0a]/90 text-[15px]">
          {SKIES.map((s) => (
            <button key={s.name} onClick={() => { onChange(s.sky); close(); }} aria-pressed={s.sky === sky} className={`flex h-10 items-center gap-2.5 pr-4 pl-3 max-lg:h-11 ${s.sky === sky ? "bg-[#f3c56b]! text-black" : ""}`}><Icon d={s.d} />{s.name}</button>
          ))}
        </div>
      )}
    </div>
  );
}
