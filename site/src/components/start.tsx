"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import type { Latest, Listed } from "@/lib/brand";
import { Home } from "./home";

/** Reads the place and building from the address, such as /us/chicago?building=w123. */
export function Start({ places, latest }: { places: Listed[]; latest: Latest | null }) {
  const path = usePathname().slice(1), q = useSearchParams(), old = q.get("place"), building = q.get("building") ?? undefined;
  const id = [path, old].find((x) => places.some((p) => p.id === x)) ?? places[0].id;
  const go = useCallback((next: string, b?: string) => {
    const url = b ? `/${next}?building=${b}` : next === places[0].id ? "/" : `/${next}`;
    if (url === location.pathname + location.search) return;
    // A new city is a step back can undo. A building in the same city is not.
    history[next === id ? "replaceState" : "pushState"](null, "", url);
  }, [places, id]);
  return <Home places={places} id={id} latest={latest} building={building && /^[wr]\d+$/.test(building) ? building : undefined} onPlace={go} />;
}
