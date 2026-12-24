"use client";
import { useEffect, useRef, useState } from "react";
import { roundOf } from "@/lib/music";
import { useText } from "./text";

/** Quiet background music, off until someone presses the button. Each place opens with its own tune, and a new place changes it. Nothing downloads before the first press. It pauses while the tab is hidden and stops when the page closes. */
export function Music({ place }: { place: string }) {
  const { t } = useText();
  const [on, setOn] = useState(false), player = useRef<HTMLAudioElement | null>(null), list = useRef<{ place: string; tracks: string[]; at: number } | null>(null);
  useEffect(() => {
    if (!on) return;
    let failed = 0, fade = 0;
    const a = (player.current ??= new Audio());
    const play = () => { a.play().catch((e: Error) => { if (e.name === "NotAllowedError") setOn(false); }); };
    const load = () => { a.volume = 1; a.src = `/music/${list.current!.tracks[list.current!.at]}.m4a`; play(); };
    const next = () => { const l = list.current!; if (++l.at >= l.tracks.length) list.current = { place, tracks: roundOf(place), at: 0 }; load(); };
    const ended = () => { failed = 0; next(); };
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
    <button onClick={() => setOn(!on)} aria-label={t("music")} aria-pressed={on} title={t(on ? "music.off" : "music.on")} className={`grid size-11 place-items-center ${on ? "bg-[#f3c56b]! text-black" : ""}`}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={`M9 18V5.500l11-2V16M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z${on ? "" : "M3 3l18 18"}`} /></svg>
    </button>
  );
}
