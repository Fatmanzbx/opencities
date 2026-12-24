import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Suspense } from "react";
import { Start } from "@/components/start";
import type { Listed } from "@/lib/brand";

export default async function Page() {
  const places: Listed[] = JSON.parse(await readFile(join(process.cwd(), "public/places/index.json"), "utf8"));
  return <Suspense><Start places={places} /></Suspense>;
}
