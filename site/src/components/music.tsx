"use client";
import { useEffect, useRef, useState } from "react";
import { useText } from "./text";

// Quiet background music, off until someone presses the button. Neighbors in this list have different rhythms.
const TRACKS = ["late-night-city", "bossa-nova", "solo-piano", "rooftop-house", "jazz-waltz", "dub-jazz", "cool-swing", "midnight-no-drums", "latin-bolero", "slow-soul"];

/** Nothing downloads before the first press. It pauses while the tab is hidden and stops when the page closes. */
export function Music() {
  const { t } = useText();
  const [on, setOn] = useState(false), player = useRef<HTMLAudioElement | null>(null), track = useRef(0);
  useEffect(() => {
    if (!on) return;
    let failed = 0;
    const a = (player.current ??= new Audio());
    const play = () => { a.play().catch((e: Error) => { if (e.name === "NotAllowedError") setOn(false); }); };
    const load = () => { a.src = `/music/${TRACKS[track.current]}.m4a`; play(); };
    const next = () => { track.current = (track.current + 1) % TRACKS.length; load(); };
    const ended = () => { failed = 0; next(); };
    // Skip a track that won't load, and turn off if none will.
    const error = () => { if (++failed < TRACKS.length) next(); else setOn(false); };
    const hide = () => { if (document.hidden) a.pause(); else play(); };
    a.addEventListener("ended", ended); a.addEventListener("error", error); document.addEventListener("visibilitychange", hide);
    if (a.src) play(); else load();
    return () => { a.removeEventListener("ended", ended); a.removeEventListener("error", error); document.removeEventListener("visibilitychange", hide); a.pause(); };
  }, [on]);
  return (
    <button onClick={() => setOn(!on)} aria-label={t("music")} aria-pressed={on} title={t(on ? "music.off" : "music.on")} className={`grid size-11 place-items-center ${on ? "bg-[#f3c56b]! text-black" : ""}`}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={`M9 18V5.5l11-2V16M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z${on ? "" : "M3 3l18 18"}`} /></svg>
    </button>
  );
}
