import * as THREE from "three";
import { DETAIL_GRID, PHOTO_ATLAS_GRID, PHOTO_BANDS, PHOTO_PAD, PHOTO_SIZE, TREE_CELL } from "./scenery-format.mjs";
import { stream, type Demand } from "./tiles.ts";

export type Scenery = { made: string; trees: Record<string, number>; photos: [number, number, number] | null; detail?: number[] };
const ATLAS_GRID = PHOTO_ATLAS_GRID, STRIDE = PHOTO_SIZE + 2 * PHOTO_PAD, SLOT_BYTES = STRIDE * STRIDE * 4;
const APPROACH = 80;
type Point = { x: number; z: number };
type Raster = ImageBitmap | HTMLImageElement;
type Asset = { rows: Int16Array } | { image: Raster };

/** Occupied cells close enough to affect a person leaving the current ground position. */
export function treeCells(at: Point, trees: Scenery["trees"]) {
  const keys: string[] = [];
  for (let z = Math.floor((at.z - APPROACH) / TREE_CELL); z <= Math.floor((at.z + APPROACH) / TREE_CELL); z++) {
    for (let x = Math.floor((at.x - APPROACH) / TREE_CELL); x <= Math.floor((at.x + APPROACH) / TREE_CELL); x++) {
      const key = `tree_${x}_${z}`;
      if (Object.hasOwn(trees, key)) keys.push(key);
    }
  }
  return keys;
}

const closeImage = (image: Raster) => { if ("close" in image) image.close(); };
async function decode(blob: Blob, signal: AbortSignal): Promise<Raster> {
  if (typeof createImageBitmap === "function") {
    const image = await createImageBitmap(blob);
    if (signal.aborted) { image.close(); signal.throwIfAborted(); }
    return image;
  }
  const url = URL.createObjectURL(blob), image = new Image();
  try { image.src = url; await image.decode(); signal.throwIfAborted(); return image; }
  finally { URL.revokeObjectURL(url); }
}

function canvas(size: number) {
  const image = Object.assign(document.createElement("canvas"), { width: size, height: size });
  return { image, pen: image.getContext("2d")!, texture: new THREE.CanvasTexture(image) };
}

/** Only the atlas and its byte-sized map are sent to shaders. Missing slots still show the wide photos. */
export function sceneryStream(base: string, data: Scenery, widths: [number, number, number] | null, small: boolean, plant: (rows: Int16Array) => () => void,
  photo: (band: number, texture: THREE.Texture | null) => void) {
  const folder = `${base}/squares/scenery-${data.made}`;
  const grids = widths ? data.photos : null, detail = grids && data.detail?.length ? new Set(data.detail) : null;
  const grid = detail ? DETAIL_GRID : grids ? Math.max(...grids) : 1, rows = grid * (detail ? 4 : 3);
  const atlas = grids ? canvas(STRIDE * ATLAS_GRID) : null, locations = new Uint8Array(grid * rows * 4);
  const lookup = new THREE.DataTexture(locations, grid, rows);
  lookup.needsUpdate = true;
  if (atlas) {
    atlas.texture.flipY = false;
    atlas.texture.generateMipmaps = false;
    atlas.texture.minFilter = THREE.LinearFilter;
  }
  const uniforms = {
    uPhotoAtlas: { value: atlas?.texture }, uPhotoLookup: { value: lookup },
    uPhotoGrid: { value: new THREE.Vector3(...(grids ?? [1, 1, 1])) }, uPhotoLookupSize: { value: grid }, uDetailGrid: { value: detail ? DETAIL_GRID : 0 },
  };
  const resident = new Map<string, Int16Array>(), wide = new Set<THREE.Texture>(), slots = Array.from({ length: ATLAS_GRID * ATLAS_GRID }, (_, i) => i);
  let treeList: Int16Array | null = null, notify: (() => void) | null = null, prep: string[] = [];
  let treeDemand: Demand[] = [], aerialDemand: Demand[] = [], area = "";
  const refresh = () => {
    if (!notify) return;
    tiles.update([
      ...prep.map((key) => ({ key, bytes: data.trees[key] * 8 })),
      ...(grids ? PHOTO_BANDS.map((_, band) => ({ key: `first_${band}`, bytes: 512 * 512 * 4 })) : []),
      ...treeDemand.slice(0, 3), ...aerialDemand, ...treeDemand.slice(3),
    ], []);
  };
  const tiles = stream<Asset>({
    budget: (small ? 9 : 12) * 1024 * 1024,
    async load(key, signal) {
      const [kind, band] = key.split("_");
      const url = kind === "first" ? `${base}/${PHOTO_BANDS[Number(band)]}-first.webp` : `${folder}/${key}.${kind === "tree" ? "bin" : "webp"}`;
      const response = await fetch(url, { signal });
      if (!response.ok) throw new Error(`Scenery: ${response.status}`);
      if (kind !== "tree") return { image: await decode(await response.blob(), signal) };
      const raw = await response.arrayBuffer();
      if (raw.byteLength !== data.trees[key] || raw.byteLength % 6) throw new Error("Incomplete tree cell");
      return { rows: new Int16Array(raw) };
    },
    mount(key, asset) {
      if ("rows" in asset) {
        const remove = plant(asset.rows);
        resident.set(key, asset.rows);
        treeList = null;
        return {
          bytes: asset.rows.byteLength * 8,
          dispose() { remove(); resident.delete(key); treeList = null; },
        };
      }
      const { image } = asset;
      try {
        const [kind, bandString, xx, yy] = key.split("_"), band = Number(bandString);
        if (kind === "first") {
          const tiny = canvas(512);
          tiny.pen.drawImage(image, 0, 0, 512, 512);
          wide.add(tiny.texture);
          photo(band, tiny.texture);
          return {
            bytes: 512 * 512 * 4,
            dispose() { photo(band, null); wide.delete(tiny.texture); tiny.texture.dispose(); },
          };
        }
        const slot = slots[0];
        if (!atlas || slot === undefined || image.width !== STRIDE || image.height !== STRIDE) throw new Error("Invalid aerial tile");
        atlas.pen.drawImage(image, (slot % ATLAS_GRID) * STRIDE, Math.floor(slot / ATLAS_GRID) * STRIDE);
        slots.shift();
        const index = ((band * grid + Number(yy)) * grid + Number(xx)) * 4;
        locations[index] = slot + 1;
        atlas.texture.needsUpdate = lookup.needsUpdate = true;
        return {
          bytes: SLOT_BYTES,
          dispose() { locations[index] = 0; lookup.needsUpdate = true; slots.push(slot); },
        };
      } finally { closeImage(image); }
    },
    change() { notify?.(); },
  });

  return {
    uniforms, tiled: Boolean(atlas),
    start(done: () => void) { notify = done; refresh(); },
    status: tiles.status,
    retry: tiles.retry,
    trees() {
      if (treeList) return treeList;
      treeList = new Int16Array([...resident.values()].reduce((n, rows) => n + rows.length, 0));
      let from = 0;
      for (const rows of resident.values()) { treeList.set(rows, from); from += rows.length; }
      return treeList;
    },
    treesReady(x: number, z: number) {
      const needed = treeCells({ x, z }, data.trees);
      if (needed.join() !== prep.join()) { prep = needed; refresh(); }
      return needed.every((key) => resident.has(key));
    },
    treesFailed(x: number, z: number) {
      const { failed } = tiles.status();
      return treeCells({ x, z }, data.trees).some((key) => failed.includes(key));
    },
    cancelTreesPrep() { if (prep.length) { prep = []; refresh(); } },
    follow(eye: Point, target: Point, distance: number) {
      const snap = (n: number) => Math.round(n / 64) * 64;
      const focus = { x: snap(target.x), z: snap(target.z) }, at = { x: snap(eye.x), z: snap(eye.z) };
      const range = Math.round(distance / 128) * 128, next = `${focus.x},${focus.z},${at.x},${at.z},${range}`;
      if (next === area) return;
      area = next;
      const treeReach = Math.min(small ? 1200 : 1800, 760 + range / 4);
      const treeNear: (Demand & { away: number })[] = [];
      for (const [key, size] of Object.entries(data.trees)) {
        const [, x, z] = key.split("_").map(Number), cx = (x + 0.5) * TREE_CELL, cz = (z + 0.5) * TREE_CELL;
        const away = Math.min(Math.hypot(cx - focus.x, cz - focus.z), Math.hypot(cx - at.x, cz - at.z));
        if (away < treeReach) treeNear.push({ key, bytes: size * 8, away });
      }
      treeDemand = treeNear.sort((a, b) => a.away - b.away);
      const aerialNear: (Demand & { away: number })[] = [];
      // A few one-meter tiles share the same fixed atlas and eviction budget as the wide layers.
      if (detail && range <= 1024) {
        const x = Math.floor(focus.x / PHOTO_SIZE) + DETAIL_GRID / 2, y = Math.floor(focus.z / PHOTO_SIZE) + DETAIL_GRID / 2;
        for (let j = y - 1; j <= y + 1; j++) for (let i = x - 1; i <= x + 1; i++) {
          if (i < 0 || i >= DETAIL_GRID || !detail.has(j * DETAIL_GRID + i)) continue;
          aerialNear.push({ key: `photo_3_${i}_${j}`, bytes: SLOT_BYTES, away: -3 + Math.abs(i - x) + Math.abs(j - y) });
        }
      }
      if (widths && grids) for (let band = 0; band < grids.length; band++) {
        const count = grids[band], size = 2 * widths[band] / count, half = size / 2;
        for (let y = 0; y < count; y++) for (let x = 0; x < count; x++) {
          const cx = (x + 0.5) * size - widths[band], cz = (y + 0.5) * size - widths[band];
          if (band && Math.max(Math.abs(cx), Math.abs(cz)) + half < widths[band - 1] * 0.83) continue;
          const gap = (a: number, b: number) => Math.max(0, Math.abs(a - b) - half);
          const away = Math.hypot(gap(cx, focus.x), gap(cz, focus.z));
          if (away < Math.min(1400, 175 + range * 0.25)) aerialNear.push({ key: `photo_${band}_${x}_${y}`, bytes: SLOT_BYTES, away: away + band * 12 });
        }
      }
      aerialDemand = aerialNear.sort((a, b) => a.away - b.away).slice(0, ATLAS_GRID * ATLAS_GRID);
      refresh();
    },
    restore() {
      if (atlas) atlas.texture.needsUpdate = true;
      lookup.needsUpdate = true;
      for (const texture of wide) texture.needsUpdate = true;
    },
    dispose() { notify = null; tiles.dispose(); atlas?.texture.dispose(); lookup.dispose(); },
  };
}
