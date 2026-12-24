// Buildings and bare ground that the city of Rio de Janeiro publishes (Instituto Pereira Passos, CC BY 4.0).
import * as Lerc from "lerc";
import { boxOf, inside, middle } from "./geo.mjs";
import { getBytes, getJson } from "./net.mjs";

const PIECES = "https://services5.arcgis.com/mgrvZxGU0bSJbVld/arcgis/rest/services/Quadras_Lotes_Edificacoes/FeatureServer/0/query", PAGE = 2000;
const GROUND = "https://tiles.arcgis.com/tiles/OlP4dGNtIcnD3RYf/arcgis/rest/services/Painel_de_Monitoramento_3D_Reviver_Centro__23032022__WEL/ImageServer/tile", ZOOM = 14;

/** Awnings, air shafts, open sheds, ruins and building sites are left out. */
const NOT = /MARQUISE|CONSTRUCAO|RUINA|FUNDACAO|BARRACO|TELHEIRO|PRISMA|ENCOBERTA/;

/** One piece of a building: its outline as [longitude, latitude] corners, its height in meters above the ground, and the number it shares with the other pieces of the same building. */
export function pieceOf({ attributes: a, geometry }) {
  const kind = (a.Tipo ?? "").toUpperCase(), rings = geometry?.rings ?? [];
  if (!rings.length || NOT.test(kind) || !(a.ALTURA >= 2 && a.ALTURA <= 250)) return null;
  const ring = [...rings].sort((p, q) => q.length - p.length)[0].slice(0, -1);
  return ring.length > 2 ? { m: Math.round(a.ALTURA * 10) / 10, ring, home: a.cod_projec || a.cod_unico, main: /EDIFICACAO|GALPAO/.test(kind), favela: /FAVELA/.test(kind) } : null;
}

/** Every piece inside a box of [south, west, north, east], asked for in small squares, because the service is slow to count far into a long list. */
export async function rioPieces([s, w, n, e], say = () => {}) {
  const STEP = 0.005, squares = [], all = new Map();
  for (let lat = Math.floor(s / STEP); lat * STEP < n; lat++) for (let lon = Math.floor(w / STEP); lon * STEP < e; lon++) squares.push([lat * STEP, lon * STEP, STEP]);
  say(`Reading ${squares.length} squares of buildings from the city of Rio de Janeiro...`);
  const read = async ([lat, lon, step]) => {
    const { features, error, exceededTransferLimit } = await getJson(`${PIECES}?${new URLSearchParams({ where: "1=1", geometry: [lon, lat, lon + step, lat + step].map((v) => v.toFixed(6)).join(","), geometryType: "esriGeometryEnvelope", inSR: "4326", outSR: "4326", geometryPrecision: "6", outFields: "FID,cod_unico,cod_projec,Tipo,ALTURA", f: "json" })}`, { timeout: 60_000 });
    if (error) throw new Error(`The city's buildings couldn't be read: ${error.message}`);
    // A crowded square comes back cut short, so it is asked for in quarters.
    if (exceededTransferLimit || features.length >= PAGE) { for (const [i, j] of [[0, 0], [0, 1], [1, 0], [1, 1]]) await read([lat + (i * step) / 2, lon + (j * step) / 2, step / 2]); return; }
    for (const f of features) { const q = pieceOf(f); if (q) all.set(f.attributes.FID, q); }
  };
  await Promise.all(Array.from({ length: 6 }, async () => { for (let q; (q = squares.pop()); ) await read(q); }));
  return [...all].sort((a, b) => a[0] - b[0]).map(([, q]) => q);
}

/** The city's pieces of a tall building, written like sections on the map. Only buildings with more than one height get any. */
export function setbacks(pieces, tall = 45) {
  const homes = new Map(), out = [];
  for (const q of pieces) if (q.home) (homes.get(q.home) ?? homes.set(q.home, []).get(q.home)).push(q);
  for (const [home, list] of homes) {
    if (list.length < 2 || list.length > 12 || Math.max(...list.map((q) => q.m)) < tall || new Set(list.map((q) => Math.round(q.m))).size < 2) continue;
    list.forEach((q, i) => out.push({ type: "way", id: home * 100 + i, tags: { "building:part": "yes", height: String(q.m) }, geometry: [...q.ring, q.ring[0]].map(([lon, lat]) => ({ lon, lat })) }));
  }
  return out;
}

/** Houses the map doesn't have, most of them in favelas. `taken` are the outlines it does have. */
export function unmapped(pieces, taken) {
  const CELL = 0.001, grid = new Map(), key = (i, j) => i * 1e6 + j;
  for (const ring of taken) { const b = boxOf(ring); for (let i = Math.floor(b[0] / CELL); i <= Math.floor(b[2] / CELL); i++) for (let j = Math.floor(b[1] / CELL); j <= Math.floor(b[3] / CELL); j++) { const k = key(i, j); (grid.get(k) ?? grid.set(k, []).get(k)).push([b, ring]); } }
  const on = ([x, y]) => (grid.get(key(Math.floor(x / CELL), Math.floor(y / CELL))) ?? []).some(([b, r]) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && inside([x, y], r));
  return pieces.filter((q) => {
    if (!q.main) return false;
    const c = middle(q.ring), spots = [c, ...q.ring.map(([x, y]) => [(x + c[0]) / 2, (y + c[1]) / 2])];
    return spots.filter(on).length < spots.length * 0.25;
  });
}

/** The bare ground, from the city's 2019 laser scan. The answer is undefined where the city has none, such as over the sea and in Niterói. */
export async function rioGround([s, w, n, e], say = () => {}) {
  const L = Lerc.default ?? Lerc, size = 2 ** ZOOM, tiles = new Map();
  await L.load();
  const px = (lon) => ((lon + 180) / 360) * size, py = (lat) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * size, wanted = [];
  for (let x = Math.floor(px(w)); x <= Math.floor(px(e)); x++) for (let y = Math.floor(py(n)); y <= Math.floor(py(s)); y++) wanted.push([x, y]);
  say(`Reading ${wanted.length} squares of bare ground from the city's laser scan...`);
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let t; (t = wanted.pop()); ) {
      const b = await getBytes(`${GROUND}/${ZOOM}/${t[1]}/${t[0]}`).catch((err) => { if (/answered 404/.test(err.message)) return null; throw err; });
      if (b) tiles.set(t.join(), L.decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)));
    }
  }));
  return groundIn((x, y) => tiles.get(`${x},${y}`), px, py);
}

/** Reads between the heights of a tile. Its last row and column repeat the next tile's first. */
export const groundIn = (tileAt, px, py) => (lat, lon) => {
  const x = px(lon), y = py(lat), t = tileAt(Math.floor(x), Math.floor(y));
  if (!t) return undefined;
  const u = (x % 1) * (t.width - 1), v = (y % 1) * (t.height - 1), i = Math.floor(u), j = Math.floor(v);
  let sum = 0, weight = 0;
  for (const [a, b, k] of [[i, j, (1 - u + i) * (1 - v + j)], [i + 1, j, (u - i) * (1 - v + j)], [i, j + 1, (1 - u + i) * (v - j)], [i + 1, j + 1, (u - i) * (v - j)]]) {
    const at = b * t.width + a;
    if (!t.mask || t.mask[at]) { sum += t.pixels[0][at] * k; weight += k; }
  }
  return weight > 0.3 ? sum / weight : undefined;
};
