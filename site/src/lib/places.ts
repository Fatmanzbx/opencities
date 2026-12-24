import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Latest, Listed } from "./brand";

const read = async (f: string) => JSON.parse(await readFile(join(process.cwd(), "public/places", f), "utf8"));
export const allPlaces = (): Promise<Listed[]> => read("index.json");
export const newest = (): Promise<Latest | null> => read("latest.json");
