"use client";
import { useRef } from "react";
import { useText } from "./text";

export type Height = "closed" | "open" | "tall";
/** The middle height: at most this many rem, and at most this share of the screen. */
type Middle = [rem: number, share: number];
const MAP: Middle = [19.5, 0.54];
/** Panel heights on a phone. The map fills whatever is left. */
export const heights = ([rem, share]: Middle): Record<Height, string> => ({ closed: "3.5rem", open: `min(${rem}rem, ${share * 100}%)`, tall: "calc(100% - 7rem)" });
export const HEIGHTS = heights(MAP);
const ORDER: Height[] = ["closed", "open", "tall"];

/** The bar on top of the phone's panel. Tap it to open or close the panel, or drag it to any of three heights. */
export function Handle({ title, height, onHeight, middle = MAP }: { title: string; height: Height; onHeight: (h: Height) => void; middle?: Middle }) {
  const { t } = useText();
  const bar = useRef<HTMLButtonElement>(null), drag = useRef<{ y: number; from: number; last: number; at: number; speed: number } | null>(null), dragged = useRef(false);
  const panel = () => bar.current!.parentElement!, room = () => panel().parentElement!.clientHeight;
  const end = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    panel().style.height = panel().style.transition = "";
    if (!dragged.current) return;
    // Settle at the nearest height, or the next one along when flicked.
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), sizes = [3.5 * rem, Math.min(middle[0] * rem, room() * middle[1]), room() - 7 * rem], now = d.from + d.y - d.last - d.speed * 160;
    onHeight(ORDER[sizes.reduce((best, s, i) => (Math.abs(s - now) < Math.abs(sizes[best] - now) ? i : best), 0)]);
  };
  return (
    <button
      ref={bar} aria-expanded={height !== "closed"} aria-label={`${t(height === "closed" ? "panel.expand" : "panel.collapse")}: ${title}`}
      onClick={() => { if (dragged.current) dragged.current = false; else onHeight(height === "closed" ? "open" : "closed"); }}
      onPointerDown={(e) => { dragged.current = false; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { y: e.clientY, from: panel().offsetHeight, last: e.clientY, at: e.timeStamp, speed: 0 }; }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || (!dragged.current && Math.abs(e.clientY - d.y) < 6)) return;
        dragged.current = true;
        d.speed = (e.clientY - d.last) / Math.max(1, e.timeStamp - d.at);
        [d.last, d.at] = [e.clientY, e.timeStamp];
        panel().style.transition = "none";
        panel().style.height = `${Math.max(48, Math.min(room() - 60, d.from + d.y - e.clientY))}px`;
      }}
      onPointerUp={end} onPointerCancel={end}
      className={`relative flex w-full shrink-0 touch-none items-center gap-3 px-4 pt-3 select-none lg:hidden ${height === "closed" ? "h-14 justify-between" : "h-12 justify-center"}`}
    >
      <span className="absolute top-2 left-1/2 h-1 w-12 -translate-x-1/2 rounded-full bg-muted/50" />
      {height === "closed" && <span className="min-w-0 truncate font-semibold">{title}</span>}
      <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-ink/8 px-3.5 py-1 text-[15px] font-medium">
        {t(height === "closed" ? "panel.expand" : "panel.collapse")}
        <svg className={height === "closed" ? "" : "rotate-180"} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 15l7-7 7 7" /></svg>
      </span>
    </button>
  );
}
