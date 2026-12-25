// Buildings measured from the air by Poland's survey office (GUGiK), which anyone may use for any purpose if they name the source.
// One file covers a county, such as Warsaw. Each building is a block with a flat top, at the middle height of the laser points on its roof.
import { inflateRawSync } from "node:zlib";
import { boxOf } from "./geo.mjs";
import { getBytes } from "./net.mjs";

/** Halls, silos and churches are far taller than their floors say. */
const HALL = /^(industrial|warehouse|silo|storage_tank|hangar|power|works|church|cathedral|chapel|stadium|sports_hall|sports_centre|train_station|transportation|theatre)$/;
/** Whether the floors on the map are a better guide than the laser's middle roof height. A tower on a wide base reads as low as the base, a garage drawn together with the tower beside it reads as high as the tower, and a building finished after the flight reads as its building site. */
export function doubtful(tags, m, flown = 2023) {
  if (Number(tags?.start_date?.match(/^\d{4}/)?.[0]) >= flown) return true;
  const said = parseFloat(tags?.["building:levels"]) * 3.3;
  if (!(said > 0) || Math.abs(said - m) <= 8) return false;
  return m < said * 0.75 || (m > said * 1.7 && !HALL.test(tags.building ?? ""));
}

/** The address that the survey office's own map gives for a county, by its official number. The first two digits are its province. */
const fileOf = (county) => `https://opendata.geoportal.gov.pl/InneDane/Budynki3D/LOD1/2024/${county.slice(0, 2)}/${county}.zip`;

/** Poland's own grid (EPSG:2180), in meters east and north, as [longitude, latitude]. A transverse Mercator around 19° east on the GRS 80 ellipsoid. `zone` is for another grid of this kind: its middle meridian, its scale there, and what it adds to the meters north. */
export function fromGrid(east, north, { lon: middle, scale: K, south } = { lon: 19, scale: 0.9993, south: 5300000 }) {
  const F = 1 / 298.257222101, N = F / (2 - F), A = (6378137 / (1 + N)) * (1 + N ** 2 / 4 + N ** 4 / 64), deg = 180 / Math.PI;
  const x = (north + south) / (K * A), y = (east - 500000) / (K * A);
  const back = [N / 2 - (2 * N ** 2) / 3 + (37 * N ** 3) / 96, N ** 2 / 48 + N ** 3 / 15, (17 * N ** 3) / 480], up = [2 * N - (2 * N ** 2) / 3 - 2 * N ** 3, (7 * N ** 2) / 3 - (8 * N ** 3) / 5, (56 * N ** 3) / 15];
  let u = x, v = y;
  back.forEach((b, i) => { const j = 2 * (i + 1); u -= b * Math.sin(j * x) * Math.cosh(j * y); v -= b * Math.cos(j * x) * Math.sinh(j * y); });
  const w = Math.asin(Math.sin(u) / Math.cosh(v));
  const lat = up.reduce((s, d, i) => s + d * Math.sin(2 * (i + 1) * w), w), lon = Math.atan2(Math.sinh(v), Math.cos(u));
  return [middle + lon * deg, lat * deg].map((d) => Math.round(d * 1e7) / 1e7);
}

/** Every building in one file: its height in meters above the lowest ground it touches, its outline, and the year of the laser scan. */
export function readBlocks(text) {
  const out = [];
  for (const [b] of text.matchAll(/<bldg:Building [\s\S]*?<\/bldg:Building>/g)) {
    const m = Number(b.match(/<bldg:measuredHeight[^>]*>([^<]+)</)?.[1]), year = Number(b.match(/name="aktZrodla">\s*<gen:value>(\d{4})/)?.[1]), list = b.match(/<gml:exterior>\s*<gml:LinearRing>\s*<gml:posList[^>]*>([^<]+)</)?.[1];
    if (!(m >= 2 && m <= 350) || !list) continue;
    // East, north and height, over and over. The first surface is the floor, and its last corner repeats the first.
    const n = list.trim().split(/\s+/).map(Number), ring = [];
    for (let i = 0; i + 5 < n.length; i += 3) ring.push(fromGrid(n[i], n[i + 1]));
    if (ring.length > 2) out.push({ m, ring, year });
  }
  return out;
}

/** The files in a zip, each with a way to unpack it. Unpacked, a county can be over a gigabyte, so its files are opened one at a time. */
export function filesIn(zip) {
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error("The survey office's file isn't a zip file");
  const out = [];
  for (let i = zip.readUInt16LE(end + 10), at = zip.readUInt32LE(end + 16); i > 0; i--) {
    const how = zip.readUInt16LE(at + 10), size = zip.readUInt32LE(at + 20), long = zip.readUInt16LE(at + 28), head = zip.readUInt32LE(at + 42);
    const from = head + 30 + zip.readUInt16LE(head + 26) + zip.readUInt16LE(head + 28), piece = zip.subarray(from, from + size);
    out.push({ name: zip.toString("utf8", at + 46, at + 46 + long), read: () => (how ? inflateRawSync(piece) : piece) });
    at += 46 + long + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return out;
}

/** Every measured building of these counties that touches a box of [south, west, north, east]. */
export async function polandBlocks(counties, [s, w, n, e], say = () => {}) {
  const out = [];
  for (const county of counties) {
    say(`Reading buildings that Poland's survey office measured from the air, county ${county}...`);
    for (const { name, read } of filesIn(await getBytes(fileOf(county), { timeout: 900_000 }))) {
      if (!name.endsWith(".gml")) continue;
      for (const q of readBlocks(read().toString("utf8"))) { const b = boxOf(q.ring); if (b[0] <= e && b[2] >= w && b[1] <= n && b[3] >= s) out.push(q); }
    }
  }
  return out;
}
