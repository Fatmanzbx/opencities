import * as THREE from "three";
import type { SceneData } from "./build.ts";
import type { Part } from "./parts.ts";
import type { Squares } from "./squares.ts";

export type Source = { name: string; license: string; url: string; used: string };
/** A straight block to click, for a landmark that isn't a building on the map, such as a bridge: from one end to the other, with its width and its lowest and highest point in meters above the map's zero. Nothing is drawn, and people walk through it. */
export type Block = { ends: [from: [lat: number, lon: number], to: [lat: number, lon: number]]; width: number; low: number; high: number };
/** One of the five stops on a place's tour. */
export type Landmark = { id: string; name: string; /** Where to click it, if the map has no building with its id. */ shape?: Block[]; names?: Record<string, string>; /** More ids that count as the same landmark. */ also?: string[]; wikidata?: string; /** Where it stands. The site works this out from the map. */ at?: [lat: number, lon: number] };
export type Place = { /** The tour: the five best-known landmarks, the first one first. */ landmarks?: Landmark[]; /** The maps right next to this one, and what tells them apart. */ beside?: import("./beside.ts").Neighbor[]; border?: [lat: number, lon: number][][]; link?: boolean; /** The stretch that a joining road draws. */ preferred?: [lat: number, lon: number][]; id: string; name: string; region: string | null; country: string; kind: "city" | "park"; center: [lat: number, lon: number]; reach: number; /** Meters above the sea of the map's zero, where its ground heights don't say. */ elevation?: number; style: string; maintainers: string[]; photos: [number, number, number] | null; /** Where the sharper photos were taken, if not at the center. */ photoSpots?: { near?: [lat: number, lon: number]; mid?: [lat: number, lon: number] }; sources: Source[]; /** Set by the site when the place loads a square at a time. */ squares?: Squares; view?: { /** Where the view opens, if not at the center. */ at?: [lat: number, lon: number]; /** Degrees clockwise from north that the view faces. */ facing?: number; distance?: number; rise?: number; lookUp?: number }; /** Where people start walking, if not in the middle of the view. */ walk?: { at: [lat: number, lon: number]; /** Degrees clockwise from north that they face. */ facing?: number; /** How far they look down, as in the view. Below 0 they look up. */ rise?: number }; heights?: string };
/** What the open map says about a building. */
export type Facts = { name?: string; height?: number; year?: string; architect?: string; use?: string; website?: string; wikidata?: string };
/** A peak, a waterfall or another named spot with a page of its own, in a park. Meters. */
export type Sight = { kind: "peak" | "fall" | "camp" | "icefall"; name: string; at: [lat: number, lon: number]; height?: number; /** Above the sea. */ elevation?: number; names?: Record<string, string> };
/** One fact a contributor added, with where it came from and when they looked. */
export type Checked = { value: string | number; source: string; checked: string };
/** One piece of a building's shape. Meters, and corners as [latitude, longitude]. */
export type Section = { outline: [lat: number, lon: number][]; base?: number; top: number; roof?: "flat" | "pointed" | "dome" | "gable" | "slope"; roofHeight?: number; slopeToward?: number; /** Which way a gable's ridge runs. */ ridge?: "long" | "short"; wall?: string; roofColor?: string; windows?: "auto" | "separate" | "glass" | "bands" | "none" };
export type BuildingEdit = { id: string; name: string; facts?: Record<string, Checked>; sections?: Section[]; /** Pages the shape and colors came from. */ shapeSources?: string[]; /** What was estimated, in plain words. */ notes?: string; by: string };
export type Business = { id: string; name: string; category: string; at: [lat: number, lon: number]; building?: string; address?: string; website: string; hours?: string; source: string; checked: string; by: string };
export type Edits = { buildings: Record<string, BuildingEdit>; businesses: Business[] };

export const flatten = ([lat0, lon0]: [number, number]) => ([lat, lon]: [number, number]) => [(lon - lon0) * 111320 * Math.cos((lat0 * Math.PI) / 180) * 2, (lat - lat0) * 111320 * 2];
const ROOF = { flat: 0, pointed: 1, dome: 2, gable: 3, slope: 4 }, WINDOWS = { auto: 0, glass: 1, bands: 2, none: 3, separate: 4 };
/** Contributed buildings are numbered from their map id, so one never changes when another is added. */
export const CONTRIBUTED = 1_000_000;
const numberOf = (id: string) => CONTRIBUTED + Number(id.slice(1)) + (id[0] === "r" ? 0.5 : 0);

/** Puts contributors' building shapes in place of the ones from the open map. */
export function applyEdits(scene: SceneData, edits: Edits, center: [number, number]): SceneData {
  const shaped = Object.values(edits.buildings).filter((b) => b.sections?.length), ids = new Set<string | 0>(shaped.map((b) => b.id));
  if (!shaped.length) return scene;
  // Corners to 5 millimeters. The digits beyond that can't be seen, and were over half of what a street of detailed houses downloads.
  const to = flatten(center), short = (v: number) => Math.round(v * 100) / 100;
  const parts = shaped.flatMap((b) => b.sections!.map((s): Part => {
    let ring = s.outline.map(to);
    if (THREE.ShapeUtils.area(ring.map(([x, y]) => new THREE.Vector2(x, y))) < 0) ring = ring.reverse();
    return [s.top * 2, (s.base ?? 0) * 2, ROOF[s.roof ?? "flat"], (s.roofHeight ?? 0) * 2, s.roof === "gable" ? Number(s.ridge === "short") : Math.round(s.slopeToward ?? 0), WINDOWS[s.windows ?? "auto"], s.wall ?? "", s.roofColor ?? "", numberOf(b.id), b.id, ...ring.flat().map(short)];
  }));
  // Remember where the replaced blocks were, so every other building keeps its look.
  const gone = [...(scene.gone ?? [])], old = new Set(gone);
  let at = -1;
  for (const [id] of scene.buildings) { do at++; while (old.has(at)); if (ids.has(id)) gone.push(at); }
  return { ...scene, gone: gone.sort((a, b) => a - b), buildings: scene.buildings.filter(([id]) => !ids.has(id)), parts: [...(scene.parts ?? []).filter((p) => !ids.has(p[9])), ...parts], models: scene.models?.filter((m) => !ids.has(m.id ?? 0)) };
}

/** 3 a contributor checked it, 2 several facts on the map, 1 a name or one fact, 0 nothing yet. */
export function howKnown(id: string | 0, facts: Record<string, Facts>, edits: Edits) {
  if (!id) return 0;
  if (edits.buildings[id]) return 3;
  const f = facts[id];
  if (!f) return 0;
  return [f.name, f.year, f.architect, f.wikidata, f.website].filter(Boolean).length > 1 ? 2 : 1;
}
export const KNOWN = ["Nothing known yet", "A name or one fact", "Several facts", "Checked by a contributor"] as const;
