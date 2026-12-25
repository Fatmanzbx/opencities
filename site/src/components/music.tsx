"use client";
import { useEffect, useRef, useState } from "react";
import { roundOf } from "@/lib/music";
import { useText } from "./text";

/** Quiet background music, off until someone presses the button. Each place opens with its own tune, and a new place changes it. While it plays, a second button skips to the next track. Nothing downloads before the first press. It pauses while the tab is hidden and stops when the page closes. */
export function Music({ place, below }: { place: string; /** The button is near the top of the screen, so the skip button goes under it. */ below?: boolean }) {
  const { t } = useText();
  const [on, setOn] = useState(false), player = useRef<HTMLAudioElement | null>(null), list = useRef<{ place: string; tracks: string[]; at: number } | null>(null), skip = useRef<() => void>(() => {});
  useEffect(() => {
    if (!on) return;
    let failed = 0, fade = 0;
    const a = (player.current ??= new Audio());
    const play = () => { a.play().catch((e: Error) => { if (e.name === "NotAllowedError") setOn(false); }); };
    const load = () => { a.volume = 1; a.src = `/music/${list.current!.tracks[list.current!.at]}.m4a`; play(); };
    const next = () => { const l = list.current!; if (++l.at >= l.tracks.length) list.current = { place, tracks: roundOf(place), at: 0 }; load(); };
    const ended = () => { failed = 0; next(); };
    // In the middle of a fade, the new place's own tune hasn't been heard yet, so it starts right away.
    skip.current = () => { failed = 0; if (fade) { clearInterval(fade); fade = 0; load(); } else next(); };
    // Skip a track that won't load, and turn off if none will.
    const error = () => { if (++failed < list.current!.tracks.length) next(); else setOn(false); };
    const hide = () => { if (document.hidden) a.pause(); else play(); };
    a.addEventListener("ended", ended); a.addEventListener("error", error); document.addEventListener("visibilitychange", hide);
    if (list.current?.place === place) { a.volume = 1; play(); }
    else {
      const playing = Boolean(list.current) && !a.ended;
      list.current = { place, tracks: roundOf(place), at: 0 };
      if (!playing) load();
      else {
        // The last place's music fades out first. iPhones ignore the volume, so there it just changes.
        play();
        fade = window.setInterval(() => { if (a.volume > 0.08) a.volume -= 0.07; else { clearInterval(fade); fade = 0; load(); } }, 50);
      }
    }
    return () => {
      // Left in the middle of a fade: the new tune hasn't started, so it starts next time.
      if (fade) { clearInterval(fade); list.current = { place: "", tracks: [], at: 0 }; }
      a.removeEventListener("ended", ended); a.removeEventListener("error", error); document.removeEventListener("visibilitychange", hide); a.pause();
    };
  }, [on, place]);
  return (
    // On a short phone, and while roaming on any phone, the skip button lines up with the whole group of buttons, clear of them and of the tour button.
    <div className={below ? "lg:relative" : "relative short:static"}>
    <button onClick={() => setOn(!on)} aria-label={t("music")} aria-pressed={on} title={t(on ? "music.off" : "music.on")} className={`grid size-11 place-items-center ${on ? "bg-[#f3c56b]! text-black" : ""}`}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={`M9 18V5.500l11-2V16M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z${on ? "" : "M3 3l18 18"}`} /></svg>
    </button>
    {on && (
      <button onClick={() => skip.current()} onMouseDown={(e) => e.preventDefault()} aria-label={t("music.next")} title={t("music.next")} className={`absolute grid size-11 place-items-center rounded-lg border border-white/15 bg-[#0a0a0a]/90 ${below ? "right-0 top-[calc(100%+.5rem)] lg:top-0 lg:right-[calc(100%+.5rem)]" : "top-0 right-[calc(100%+.5rem)] short:top-22"}`}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 5l10 7-10 7ZM19 5v14" /></svg>
      </button>
    )}
    </div>
  );
}
