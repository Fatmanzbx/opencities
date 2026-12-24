import { Suspense } from "react";
import { Start } from "@/components/start";
import { allPlaces, newest } from "@/lib/places";

export default async function Page() {
  const [places, latest] = await Promise.all([allPlaces(), newest()]);
  return <Suspense><Start places={places} latest={latest} /></Suspense>;
}
