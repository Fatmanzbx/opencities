"use client";
import { useEffect, useRef } from "react";
import { useText } from "./text";

export const WIDTH = 430;
const MIN = 340, KEY = "opencities-panel";
const fit = (w: number) => Math.round(Math.max(MIN, Math.min(w, 760, innerWidth * 0.6)));

/** The edge of the desktop panel. Drag it to change the width, or use its button to close and reopen the panel. */
export function Divider({ width, open, onWidth, onOpen }: { width: number; open: boolean; onWidth: (w: number) => void; onOpen: (open: boolean) => void }) {
  const { t } = useText();
  const bar = useRef<HTMLDivElement>(null), from = useRef<{ x: number; width: number; now: number } | null>(null), set = useRef(onWidth);
  set.current = onWidth;
  useEffect(() => { try { const w = Number(localStorage.getItem(KEY)); if (w) set.current(fit(w)); } catch { /* storage is blocked */ } }, []);
  const save = (w: number) => { onWidth(w); try { localStorage.setItem(KEY, String(w)); } catch { /* storage is blocked */ } };
  const end = () => {
    const f = from.current;
    from.current = null;
    if (!f || f.now === f.width) return;
    // Dragged well past the narrowest width means close it.
    if (f.now < MIN - 110) { bar.current!.parentElement!.style.setProperty("--side", `${f.width}px`); onOpen(false); } else save(fit(f.now));
  };
  return (
    <div ref={bar} className="relative z-20 w-0 max-lg:hidden">
      {open && (
        <div
          role="separator" aria-orientation="vertical" aria-label={t("panel.width")} aria-valuenow={width} aria-valuemin={MIN} aria-valuemax={760} tabIndex={0} title={t("panel.drag")}
          onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX, width, now: width }; }}
          onPointerMove={(e) => { const f = from.current; if (!f) return; f.now = f.width + e.clientX - f.x; bar.current!.parentElement!.style.setProperty("--side", `${fit(f.now)}px`); }}
          onPointerUp={end} onPointerCancel={end} onDoubleClick={() => save(WIDTH)}
          onKeyDown={(e) => { const step = { ArrowLeft: -24, ArrowRight: 24 }[e.key]; if (step) { e.preventDefault(); save(fit(width + step)); } }}
          className="absolute inset-y-0 -left-1.5 w-3 cursor-col-resize touch-none after:absolute after:inset-y-0 after:left-1/2 after:w-0.5 after:-translate-x-1/2 hover:after:bg-blue active:after:bg-blue"
        />
      )}
      <button onClick={() => onOpen(!open)} aria-expanded={open} aria-label={t(open ? "panel.close" : "panel.open")} title={t(open ? "panel.close" : "panel.open")} className="absolute top-1/2 left-0 grid h-14 w-6 -translate-y-1/2 place-items-center glass rounded-r-lg border-l-0">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={open ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} /></svg>
      </button>
    </div>
  );
}
