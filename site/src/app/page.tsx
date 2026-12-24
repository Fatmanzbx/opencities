import { Suspense } from "react";
import { Start } from "@/components/start";
import { allPlaces } from "@/lib/places";

export default async function Page() {
  return <Suspense><Start places={await allPlaces()} /></Suspense>;
}
