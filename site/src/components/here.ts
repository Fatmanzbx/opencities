"use client";
import { useSyncExternalStore } from "react";
import { LIVE } from "@/lib/live";

type Here = { total: number; places: Record<string, number> };
const NOBODY: Here = { total: 0, places: {} }, listeners = new Set<() => void>();
let now = NOBODY, timer: ReturnType<typeof setInterval> | undefined;
const ask = () => {
  if (document.hidden) return;
  fetch("/api/here").then((r) => (r.ok ? r.json() : NOBODY)).then((a: Here) => { now = a; for (const tell of listeners) tell(); }).catch(() => {});
};
const listen = (tell: () => void) => {
  listeners.add(tell);
  if (LIVE && listeners.size === 1) { ask(); timer = setInterval(ask, 60_000); document.addEventListener("visibilitychange", ask); }
  return () => { listeners.delete(tell); if (!listeners.size) { clearInterval(timer); document.removeEventListener("visibilitychange", ask); } };
};
/** How many people roam in public right now, in each place and together. It asks once for the whole page, and again every minute while someone looks at it. */
export const useHere = () => useSyncExternalStore(listen, () => now, () => NOBODY);
