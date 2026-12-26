"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect } from "react";
import type { Listed } from "@/lib/brand";
import { track } from "@/lib/analytics";
import { addressIn, MAPS, pathOf, readAddress } from "@/lib/language";
import { Home, type To } from "./home";
import { useNear } from "./near";

/** Reads the address: a place and building such as /chicago?building=w123, or a page such as /use?place=washington. A language comes before a page and after a place, as in /zh/use and /chicago/zh. */
export function Start({ places }: { places: Listed[] }) {
  const at = readAddress(usePathname()), path = at?.rest.slice(1), language = at?.language ?? "en", q = useSearchParams(), asked = q.get("place"), building = q.get("building") ?? undefined;
  // The first place in the list opens by default, or the closest city for a visitor who asked for it.
  const near = useNear(places), first = near ?? places[0].id, plain = first === places[0].id;
  const // Older links give the whole id, as in /use?place=us/washington.
    id = [path, asked].flatMap((x) => (x && places.find((p) => p.id === x || pathOf(p.id) === `/${x}`)?.id) || [])[0] ?? first, page = MAPS.find((p) => p === path);
  const go = useCallback((next: string, { page: to, building: b, replace }: To = {}) => {
    const main = plain && next === places[0].id;
    const url = addressIn(language, to ? `/${to}${main ? "" : `?place=${pathOf(next).slice(1)}`}` : b ? `${pathOf(next)}?building=${b}` : main ? "/" : pathOf(next));
    if (url === location.pathname + location.search) return;
    // A new city or page is a step back can undo. A building in the same city is not, nor is roaming into the next city.
    history[replace || (next === id && to === page) ? "replaceState" : "pushState"](null, "", url);
  }, [places, id, page, language, plain]);
  // "/" is a different city for others, so the address says which one this is and can be shared.
  useEffect(() => { if (path === "" && !plain) history.replaceState(null, "", addressIn(language, pathOf(first))); }, [path, plain, first, language]);
  const opened = building && /^[nwr]\d+$/.test(building) ? building : undefined;
  useEffect(() => { if (opened) track("building opened", { place: id, building: opened }); }, [id, opened]);
  return <Home places={places} id={id} page={page} building={opened} touring={q.get("tour") === "1"} onGo={go} />;
}
