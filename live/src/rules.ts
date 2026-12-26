import { type PaintName, PAINTS, type Way, WAYS } from "opencities/kit";

/** Who someone can be, and what they can wear. People come in the hoodie, so only the other outfits are named, as in "a+astronaut". */
export const PEOPLE = ["a", "b", "c", "d", "e", "f", "g", "h", "i"], OUTFITS = ["hoodie", "hero", "aviator", "astronaut"] as const;
/** Everything people can say to each other. The first eight have keys of their own. Add new ones at the end, because they are sent by number. */
export const EMOJI = [
  "👋", "❤️", "😂", "😮", "👍", "🎉", "📸", "👉",
  "😀", "😊", "😍", "🥰", "😎", "🤩", "🥳", "😜",
  "🤔", "🙃", "😴", "🥱", "😅", "😭", "🥺", "😱",
  "🤯", "🥶", "🥵", "🤗", "🫡", "🤝", "👏", "🙌",
  "🙏", "💪", "✌️", "🤞", "👌", "🤙", "👆", "👇",
  "👈", "👀", "💯", "🔥", "✨", "⭐", "🌈", "☀️",
  "🌙", "❄️", "🌧️", "🌸", "🌳", "⛰️", "🌊", "🏙️",
  "🌉", "🗽", "🗼", "🏠", "🚀", "🚗", "🚲", "✈️",
  "☕", "🍕", "🍜", "🍦", "🎂", "🎵", "⚽", "🐶",
] as const;

/** How many names there are to choose from. Every language has its own list, and only the number of a name is sent, so nobody can write one. */
export const NAMES = 100;
/** The most people on one map. Whoever comes next roams alone until someone leaves. */
export const FULL = 50;
/** The most avatars from one browser, on all maps together: two windows side by side, and no more. */
export const EACH = 2;
/** The most people from one internet address, on all maps together. A whole school shares one address, so this only stops a flood. */
export const CROWD = 100;
/** The random id that a browser made for itself and keeps, from an address such as `?d=0123…`: 32 hex digits, or null for anything else. It says nothing about the person or the device. */
export const deviceIn = (search: string) => { const d = new URLSearchParams(search).get("d"); return d !== null && /^[0-9a-f]{32}$/.test(d) ? d : null; };
/** The part of an internet address that belongs to one home or office. With IPv6 that is the first half, because each home has the rest to itself. */
export function homeOf(ip: string) {
  if (!ip.includes(":")) return ip;
  const [a, b] = ip.toLowerCase().split("::"), front = a ? a.split(":") : [], back = b ? b.split(":") : [];
  const all = b === undefined ? front : [...front, ...Array<string>(Math.max(0, 8 - front.length - back.length)).fill("0"), ...back];
  return all.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, "")).join(":");
}
/** The server closes a connection with this when it was sent too much. */
export const FLOOD = 4002;
/** A message is never longer than this. */
export const LONGEST = 512;

/** Where someone is on Earth, in degrees and in meters above the sea, which way they face, and how they get around. */
export type Spot = { lat: number; lon: number; y: number; turn: number; /** Off the ground. */ air: boolean; /** Held up by something, instead of falling. */ hover: boolean; way: Way; coat: PaintName };
export type Packed = readonly [lat: number, lon: number, y: number, turn: number, up: number, way: string, coat: string];
export type Said = { t: "join"; avatar: string; /** The number of a name, if they chose one. */ name?: number } | { t: "at"; at: Packed } | { t: "emoji"; n: number };
export type Heard =
  | { t: "hello"; people: { id: string; avatar: string; name?: number; at: Packed }[] }
  | { /** No free place here now. */ t: "full" }
  | { t: "at"; id: string; at: Packed; /** Only the first time, and so is the name. */ avatar?: string; name?: number }
  | { t: "emoji"; id: string; n: number }
  | { t: "gone"; id: string };

const round = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits;
export const pack = (s: Spot): Packed => [round(s.lat, 7), round(s.lon, 7), round(s.y, 2), round(Math.atan2(Math.sin(s.turn), Math.cos(s.turn)), 2), Number(s.air) + 2 * Number(s.hover), s.way, s.coat];
export const unpack = ([lat, lon, y, turn, up, way, coat]: Packed): Spot => ({ lat, lon, y, turn, air: (up & 1) > 0, hover: (up & 2) > 0, way: way as Way, coat: coat as PaintName });

const within = (v: unknown, least: number, most: number): v is number => typeof v === "number" && v >= least && v <= most;
export const isAvatar = (v: unknown): v is string => {
  if (typeof v !== "string") return false;
  const [person, outfit, more] = v.split("+");
  return more === undefined && PEOPLE.includes(person) && (outfit === undefined || (outfit !== "hoodie" && (OUTFITS as readonly string[]).includes(outfit)));
};
export const isName = (v: unknown): v is number => Number.isInteger(v) && within(v, 0, NAMES - 1);
const isSpot = (v: unknown): v is Packed => Array.isArray(v) && v.length === 7
  && within(v[0], -90, 90) && within(v[1], -180, 180) && within(v[2], -1000, 20_000) && within(v[3], -4, 4) && Number.isInteger(v[4]) && within(v[4], 0, 3)
  && (WAYS as readonly unknown[]).includes(v[5]) && typeof v[6] === "string" && Object.hasOwn(PAINTS, v[6]);

/** What a browser said, or null for anything it shouldn't. Only the parts we know are kept, so nobody can pass words along. */
export function read(text: unknown): Said | null {
  if (typeof text !== "string" || text.length > LONGEST) return null;
  let m: Record<string, unknown> | null;
  try { m = JSON.parse(text); } catch { return null; }
  if (!m || typeof m !== "object") return null;
  if (m.t === "join" && isAvatar(m.avatar)) return { t: "join", avatar: m.avatar, ...(isName(m.name) && { name: m.name }) };
  if (m.t === "at" && isSpot(m.at)) return { t: "at", at: m.at };
  if (m.t === "emoji" && Number.isInteger(m.n) && within(m.n, 0, EMOJI.length - 1)) return { t: "emoji", n: m.n };
  return null;
}

/** The map in an address such as /us/new-york. A road between two cities is a map too, such as connector/bay-bridge. */
export const roomIn = (path: string) => /^\/((?:[a-z]{2}|connector)\/[a-z0-9-]{1,80})$/.exec(path)?.[1] ?? null;

/** What one person may send: 8 steps and 1 emoji a second. The rest is left out, and someone who keeps going is a flood. */
export function limits() {
  let since = 0, steps = 0, all = 0, said = -Infinity, bad = 0;
  return (kind: Said["t"] | null, now: number): "ok" | "skip" | "flood" => {
    if (now - since >= 1000) { bad = all > 20 ? bad + 1 : 0; since = now; steps = all = 0; }
    all++;
    if (all > 100 || (all > 20 && bad >= 3)) return "flood";
    if (kind === null) return "skip";
    if (kind === "at") return ++steps > 8 ? "skip" : "ok";
    if (kind === "emoji") { if (now - said < 1000) return "skip"; said = now; }
    return "ok";
  };
}
