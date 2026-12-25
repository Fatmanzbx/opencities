"use client";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Listed } from "@/lib/brand";
import { closest, NEAR, readSpot, rounded, type Spot } from "@/lib/near";
import { useText } from "./text";

const listeners = new Set<() => void>();
const listen = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
let now: string | null | undefined;
const saved = () => { if (now === undefined) try { now = localStorage.getItem(NEAR); } catch { now = null; /* storage is blocked */ } return now; };

/** Remembers about where the visitor is, only in this browser, so the map opens on their closest city from now on. */
export function remember(spot: Spot) {
  now = rounded(spot).join(",");
  try { localStorage.setItem(NEAR, now); } catch { /* storage is blocked */ }
  listeners.forEach((f) => f());
}
/** The closest city, for a visitor who asked for it. It is worked out on every visit, because a closer one may have been added. */
export function useNear(places: Listed[]) {
  const spot = useSyncExternalStore(listen, saved, () => null);
  return useMemo(() => { const at = readSpot(spot); return at ? closest(places, at)?.id : undefined; }, [places, spot]);
}

export type OnNear = (place: Listed | null, spot?: Spot) => void;
/** Asks the browser where the visitor is, only when they press it, and finds the closest city. */
export function NearButton({ places, onFound, className = "", short = false }: { places: Listed[]; onFound: OnNear; className?: string; /** Only the icon, where there is little room, or only on a phone. */ short?: boolean | "phone" }) {
  const { t } = useText(), [busy, setBusy] = useState(false), here = useRef(true), found = useRef(onFound);
  found.current = onFound;
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const ask = () => {
    const end = (place: Listed | null, spot?: Spot) => { if (!here.current) return; setBusy(false); found.current(place, spot); };
    if (!navigator.geolocation) return end(null);
    setBusy(true);
    navigator.geolocation.getCurrentPosition(({ coords: c }) => { const spot: Spot = [c.latitude, c.longitude]; end(closest(places, spot) ?? null, spot); }, () => end(null), { timeout: 15_000, maximumAge: 3_600_000 });
  };
  return (
    <button type="button" onClick={ask} disabled={busy} aria-busy={busy} aria-label={t("near")} title={t("near")} className={`flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-line bg-page px-3 font-medium whitespace-nowrap hover:bg-surface ${className}`}>
      <svg className={busy ? "motion-safe:animate-spin" : ""} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><circle cx="12" cy="12" r="6.5" /><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3" /><circle cx="12" cy="12" r="1.500" fill="currentColor" /></svg>
      <span className={short === "phone" ? "max-lg:hidden" : short ? "max-xl:hidden" : ""}>{t("near")}</span>
    </button>
  );
}
