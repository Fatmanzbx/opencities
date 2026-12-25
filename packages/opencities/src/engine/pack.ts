import type { SceneData } from "./build.ts";

/** Lists of outlines and lines, and how many numbers each row has before its first corner. */
const LISTS = { green: 0, water: 0, roads: 1 } as const;
type Name = keyof typeof LISTS;
/** A map whose corners in these lists are written as changes from the one before. */
export type Packed<T> = T & { packed?: Name[] };

const walk = (rows: number[][], from: number, back: boolean) => {
  let x = 0, y = 0;
  return rows.map((row) => {
    const out = row.slice();
    for (let i = from; i + 1 < row.length; i += 2) {
      if (back) { x = out[i] += x; y = out[i + 1] += y; } else { out[i] -= x; out[i + 1] -= y; x = row[i]; y = row[i + 1]; }
    }
    return out;
  });
};

/** Writes corners as changes from the one before, across the whole list. The numbers are the same after unpacking, and compress to about half. A list with anything but whole numbers stays as it is. */
export function pack<T extends Partial<Pick<SceneData, Name>>>(data: T): Packed<T> {
  const out: Packed<T> = { ...data }, done: Name[] = [];
  for (const name of Object.keys(LISTS) as Name[]) {
    const rows = data[name] as number[][] | undefined, from = LISTS[name];
    if (!rows?.length || !rows.every((r) => (r.length - from) % 2 === 0 && r.slice(from).every(Number.isSafeInteger))) continue;
    (out as Record<Name, unknown>)[name] = walk(rows, from, false);
    done.push(name);
  }
  if (done.length) out.packed = done;
  return out;
}

/** The map as it was before `pack`. */
export function unpack<T extends Partial<Pick<SceneData, Name>>>(data: Packed<T>): T {
  if (!data?.packed) return data;
  const { packed, ...rest } = data, out = rest as unknown as T;
  for (const name of packed) if (name in LISTS) (out as Record<Name, unknown>)[name] = walk(data[name] as number[][], LISTS[name], true);
  return out;
}
