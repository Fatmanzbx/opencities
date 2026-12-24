import { Suspense } from "react";
import { Start } from "@/components/start";
import { inEvery } from "@/lib/meta";
import { allPlaces } from "@/lib/places";

export const metadata = { alternates: inEvery("/") };

export default async function Page() {
  return <Suspense><Start places={await allPlaces()} /></Suspense>;
}
