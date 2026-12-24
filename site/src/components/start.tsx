"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import type { Listed } from "@/lib/brand";
import { Home, type Page, type To } from "./home";

const PAGES: Page[] = ["contribute", "use", "explore"];

/** Reads the address: a place and building such as /us/chicago?building=w123, or a page such as /use?place=us/washington. */
export function Start({ places }: { places: Listed[] }) {
  const path = usePathname().slice(1), q = useSearchParams(), asked = q.get("place"), building = q.get("building") ?? undefined;
  const id = [path, asked].find((x) => places.some((p) => p.id === x)) ?? places[0].id, page = PAGES.find((p) => p === path);
  const go = useCallback((next: string, { page: to, building: b }: To = {}) => {
    const first = next === places[0].id;
    const url = to ? `/${to}${first ? "" : `?place=${next}`}` : b ? `/${next}?building=${b}` : first ? "/" : `/${next}`;
    if (url === location.pathname + location.search) return;
    // A new city or page is a step back can undo. A building in the same city is not.
    history[next === id && to === page ? "replaceState" : "pushState"](null, "", url);
  }, [places, id, page]);
  return <Home places={places} id={id} page={page} building={building && /^[wr]\d+$/.test(building) ? building : undefined} onGo={go} />;
}
