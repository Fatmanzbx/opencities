"use client";
import { useSearchParams } from "next/navigation";
import type { Listed } from "@/lib/brand";
import { Home } from "./home";

/** Opens the place and building named in the link, or the first place. */
export function Start({ places }: { places: Listed[] }) {
  const q = useSearchParams(), id = q.get("place"), building = q.get("building") ?? undefined;
  return <Home places={places} first={places.some((p) => p.id === id) ? id! : places[0].id} building={building && /^[wr]\d+$/.test(building) ? building : undefined} />;
}
