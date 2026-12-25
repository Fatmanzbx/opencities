// Building outlines from the Overture Maps Foundation, for cities where the map lacks most houses. Overture joins OpenStreetMap with outlines that Microsoft and Google found in aerial and satellite photos, all under the ODbL.
import { parquetMetadataAsync, parquetReadObjects } from "hyparquet";
import { compressors } from "hyparquet-compressors";
import { getBytes, getJson, RECENT } from "./net.mjs";

const STAC = "https://stac.overturemaps.org";

/** Who to credit, by Overture's name for each source. OpenStreetMap is left out, because the map already has those. */
export const FOUND = { "Microsoft ML Buildings": "Microsoft", "Google Open Buildings": "Google" };

/** The newest release, such as 2026-12-16.0. Overture keeps only the last few, so an older one can't be asked for. */
async function newest() {
  const { links } = await getJson(`${STAC}/catalog.json`, { maxAge: RECENT });
  const all = links.filter((l) => l.rel === "child").map((l) => l.href.match(/(\d{4}-\d\d-\d\d\.\d+)\/catalog\.json$/)?.[1]).filter(Boolean).sort();
  if (!all.length) throw new Error("Overture lists no release");
  return all.at(-1);
}

/** A file on the web, read in pieces as they are needed, each kept on disk like any other download. */
async function remote(url) {
  const head = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(60_000) });
  const byteLength = Number(head.headers.get("content-length"));
  if (!head.ok || !byteLength) throw new Error(`${new URL(url).host} answered ${head.status}`);
  return { byteLength, slice: async (start, end = byteLength) => { const b = await getBytes(url, { range: [start, end - start], timeout: 120_000 }); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); } };
}

const size = (r) => Math.abs(r.reduce((t, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return t + x * b - a * y; }, 0));

/** One building as a piece: its outer ring as [longitude, latitude] corners without the repeated last one, its height in meters where Overture has one, and who found it. */
export function pieceOf(r) {
  const found = r.sources?.map((s) => FOUND[s.dataset]).find(Boolean);
  if (!found || r.sources.some((s) => s.dataset === "OpenStreetMap") || r.is_underground) return null;
  const g = r.geometry, ring = g?.type === "Polygon" ? g.coordinates[0] : g?.type === "MultiPolygon" ? g.coordinates.map((p) => p[0]).sort((a, b) => size(b) - size(a))[0] : null;
  if (!ring || ring.length < 4) return null;
  const m = Number(r.height);
  return { ring: ring.slice(0, -1), ...(m >= 2 && m <= 250 && { m: Math.round(m * 10) / 10 }), main: true, found };
}

/** Every building inside a box of [south, west, north, east] that OpenStreetMap doesn't supply. Only the parts of Overture's files whose own box overlaps it are downloaded. */
export async function overturePieces([s, w, n, e], say = () => {}) {
  const release = await newest(), files = await getJson(`${STAC}/${release}/buildings/building/collection.json`, { maxAge: RECENT });
  const boxes = files.extent.spatial.bbox.slice(1), over = (x0, y0, x1, y1) => x0 <= e && x1 >= w && y0 <= n && y1 >= s;
  const wanted = boxes.flatMap((b, i) => (over(...b) ? [i] : []));
  say(`Reading buildings from ${wanted.length} of Overture's ${boxes.length} files (release ${release})...`);
  const out = [];
  for (const i of wanted) {
    const item = await getJson(`${STAC}/${release}/buildings/building/${String(i).padStart(5, "0")}/${String(i).padStart(5, "0")}.json`, { maxAge: RECENT });
    const url = Object.values(item.assets).map((a) => a.href).find((h) => h.startsWith("https://") && h.includes(".s3.") && h.endsWith(".parquet"));
    if (!url) throw new Error(`Overture's file ${i} has no address to read`);
    const file = await remote(url), metadata = await parquetMetadataAsync(file);
    const stat = (g, name) => g.columns.find((c) => c.meta_data.path_in_schema.join(".") === name)?.meta_data.statistics;
    let start = 0;
    for (const g of metadata.row_groups) {
      const rows = Number(g.num_rows), [x0, y0, x1, y1] = ["xmin", "ymin", "xmax", "ymax"].map((k) => stat(g, `bbox.${k}`)), lo = (t) => Number(t?.min_value ?? t?.min), hi = (t) => Number(t?.max_value ?? t?.max);
      if (over(lo(x0), lo(y0), hi(x1), hi(y1))) {
        for (const r of await parquetReadObjects({ file, metadata, compressors, rowStart: start, rowEnd: start + rows, columns: ["bbox", "sources", "height", "is_underground", "geometry"] })) {
          const b = r.bbox;
          if (!over(b.xmin, b.ymin, b.xmax, b.ymax)) continue;
          const q = pieceOf(r);
          if (q) out.push(q);
        }
      }
      start += rows;
    }
  }
  const by = Object.entries(Object.groupBy(out, (q) => q.found)).map(([k, v]) => `${v.length} from ${k}`).join(", ");
  say(`Overture has ${out.length} buildings here that OpenStreetMap doesn't supply${by ? `: ${by}` : ""}.`);
  return out;
}
