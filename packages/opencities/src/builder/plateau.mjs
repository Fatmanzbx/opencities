// Heights from PLATEAU, the Japanese government's open 3D city models. One tile covers about 1 km and can be hundreds of megabytes, so tiles are read as they arrive and only outlines and heights are kept.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AGENT, cacheDir, getJson } from "./net.mjs";

const START = "<bldg:Building ", ENDS = ["</bldg:lod0RoofEdge>", "</bldg:lod0FootPrint>"], CATALOG = "https://api.plateauview.mlit.go.jp/datacatalog/citygml/";

/** One building's height and outline from its first lines, or null when either is missing. A height under 2 m or over 700 m stands for "not known". */
export function readBuilding(text) {
  const m = Number(text.match(/<bldg:measuredHeight[^>]*>([^<]+)</)?.[1]);
  if (!(m >= 2 && m <= 700)) return null;
  const at = Math.max(text.indexOf("<bldg:lod0RoofEdge>"), text.indexOf("<bldg:lod0FootPrint>"));
  if (at < 0) return null;
  let ring = null, most = 0;
  for (const [, list] of text.slice(at).matchAll(/<gml:exterior>[\s\S]*?<gml:posList[^>]*>([^<]+)</g)) {
    // Latitude, longitude and height, over and over. The last corner repeats the first.
    const n = list.trim().split(/\s+/).map(Number), r = [];
    for (let i = 0; i + 5 < n.length; i += 3) r.push([Math.round(n[i + 1] * 1e7) / 1e7, Math.round(n[i] * 1e7) / 1e7]);
    const size = Math.abs(r.reduce((s, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return s + (x - r[0][0]) * (b - r[0][1]) - (a - r[0][0]) * (y - r[0][1]); }, 0));
    if (r.length > 2 && size > most) [ring, most] = [r, size];
  }
  return ring && { m, ring };
}

/** Finds buildings in a file that arrives in pieces. */
export function reader(keep) {
  let rest = Buffer.alloc(0);
  return (piece) => {
    const b = rest.length ? Buffer.concat([rest, piece]) : piece;
    let at = 0;
    for (;;) {
      const from = b.indexOf(START, at);
      if (from < 0) { rest = b.subarray(Math.max(at, b.length - START.length)); return; }
      const ends = ENDS.map((e) => { const i = b.indexOf(e, from); return i < 0 ? Infinity : i + e.length; }), next = b.indexOf(START, from + 1), end = Math.min(...ends);
      // Without an outline of its own, it would borrow the next one's.
      if (next > 0 && next < end) { at = next; continue; }
      if (end === Infinity) { rest = b.subarray(from); return; }
      const found = readBuilding(b.toString("utf8", from, end));
      if (found) keep(found);
      at = end;
    }
  };
}

/** Reads a file as it arrives and keeps only what `start` finds in it. */
async function readTile(url, kind, start) {
  const file = join(cacheDir, `plateau-${kind}${createHash("sha256").update(url).digest("hex").slice(0, 24)}.json`);
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  let last;
  for (let i = 0; i < 4; i++) {
    try {
      const { take, result } = start(), r = await fetch(url, { headers: { "User-Agent": AGENT }, signal: AbortSignal.timeout(600_000) });
      if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`);
      for await (const piece of r.body) take(Buffer.from(piece.buffer, piece.byteOffset, piece.length));
      const out = result();
      mkdirSync(cacheDir, { recursive: true });
      writeFileSync(file, JSON.stringify(out));
      return out;
    } catch (e) { last = e; await new Promise((f) => setTimeout(f, 3000 * (i + 1))); }
  }
  throw last;
}
const buildings = () => { const out = []; return { take: reader((b) => out.push(b)), result: () => out }; };

/** The size of a square of ground whose corners are averaged, in degrees. About 22 m. */
const SQUARE = [0.0002, 0.00025], LIST = "<gml:posList>";
const squareOf = (lat, lon) => Math.floor(lat / SQUARE[0]) * 1e7 + Math.floor(lon / SQUARE[1]);

/** Averages the bare ground's corners by square, from a file of small triangles that arrives in pieces. The result lists each square, its height and how many corners it had. */
export function groundReader() {
  const sums = new Map();
  let rest = Buffer.alloc(0);
  return {
    take(piece) {
      const b = rest.length ? Buffer.concat([rest, piece]) : piece;
      let at = 0;
      for (;;) {
        const from = b.indexOf(LIST, at), end = from < 0 ? -1 : b.indexOf("<", from + LIST.length);
        if (end < 0) { rest = b.subarray(from < 0 ? Math.max(at, b.length - LIST.length) : from); return; }
        // Triangles share their corners, so the first corner of each is enough.
        const [lat, lon, z] = b.toString("latin1", from + LIST.length, Math.min(end, from + 100)).trim().split(/\s+/, 3).map(Number);
        at = end;
        if (!(lat && lon && z > -100 && z < 4000)) continue;
        const k = squareOf(lat, lon), s = sums.get(k);
        if (s) { s[0] += z; s[1]++; } else sums.set(k, [z, 1]);
      }
    },
    result: () => [...sums].map(([k, [z, n]]) => [k, Math.round((z / n) * 100) / 100, n]),
  };
}

/** A building on the border of two wards can be in both of their files. */
export function once(list) {
  const seen = new Set();
  return list.filter(({ m, ring }) => { const k = `${ring.length},${m},${ring.reduce((s, p) => s + p[0], 0).toFixed(5)},${ring.reduce((s, p) => s + p[1], 0).toFixed(5)}`; return !seen.has(k) && seen.add(k); });
}

async function tilesOf([s, w, n, e], kind) {
  const { cities } = await getJson(`${CATALOG}r:${[w, s, e, n].map((v) => v.toFixed(5)).join(",")}`);
  return [...new Set(cities.flatMap((c) => (c.files[kind] ?? []).map((f) => f.url)))];
}

/** Reads the bare ground inside a box, and returns a way to ask for its height in meters. The answer is null where it isn't known, such as over water. */
export async function plateauGround(box, say = () => {}) {
  const tiles = await tilesOf(box, "dem"), all = new Map();
  say(`Reading ${tiles.length} files of bare ground from PLATEAU...`);
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let url; (url = tiles.pop()); ) for (const [k, z, n] of await readTile(url, "ground-", groundReader)) { const s = all.get(k); if (s) { s[0] += z * n; s[1] += n; } else all.set(k, [z * n, n]); }
  }));
  return (lat, lon) => {
    let z = 0, n = 0;
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) { const s = all.get(squareOf(lat + i * SQUARE[0], lon + j * SQUARE[1])); if (s) { const w = i || j ? 0.4 : 1; z += (s[0] / s[1]) * w; n += w; } }
    return n ? z / n : null;
  };
}

/** Every building's height and outline, as [longitude, latitude] corners, inside a box of [south, west, north, east]. */
export async function plateau(box, say = () => {}) {
  const tiles = await tilesOf(box, "bldg"), out = [], total = tiles.length;
  say(`Reading ${total} tiles of PLATEAU, the government's 3D city model...`);
  let done = 0, told = 0;
  await Promise.all(Array.from({ length: 10 }, async () => {
    for (let url; (url = tiles.pop()); ) {
      for (const b of await readTile(url, "", buildings)) out.push(b);
      if (++done / total >= told + 0.2) { told = Math.floor((done / total) * 5) / 5; say(`  ${Math.round(told * 100)}%`); }
    }
  }));
  return once(out);
}
