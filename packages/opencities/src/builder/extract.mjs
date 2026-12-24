// Reads a downloaded piece of OpenStreetMap (.osm.pbf), so a big city doesn't have to be asked of the busy free service.
// The format is described at https://wiki.openstreetmap.org/wiki/PBF_Format.
import { closeSync, openSync, readSync, fstatSync } from "node:fs";
import { inflateSync } from "node:zlib";

/** A small protocol buffer reader. Numbers stay exact up to 2^53, which map ids are far below. */
class Reader {
  constructor(b, at = 0, end = b.length) { this.b = b; this.at = at; this.end = end; }
  int() {
    const { b } = this;
    let v = b[this.at++];
    if (v < 128) return v;
    v &= 127;
    for (let by = 128; ; by *= 128) { const x = b[this.at++]; v += (x & 127) * by; if (x < 128) return v; }
  }
  /** Numbers that may be negative are folded, so small ones stay short. */
  signed() { const v = this.int(); return v % 2 ? -(v + 1) / 2 : v / 2; }
  sub() { const n = this.int(), r = new Reader(this.b, this.at, this.at + n); this.at += n; return r; }
  /** Calls back with each field's number, and skips what the callback didn't read. */
  each(on) {
    while (this.at < this.end) {
      const tag = this.int(), kind = tag & 7, from = this.at;
      if (on(tag >> 3) !== undefined) continue;
      this.at = from;
      if (kind === 0) this.int(); else if (kind === 2) { const n = this.int(); this.at += n; } else this.at += kind === 1 ? 8 : 4;
    }
  }
  list(read = (r) => r.int()) { const r = this.sub(), out = []; while (r.at < r.end) out.push(read(r)); return out; }
}

function* blocks(file) {
  const fd = openSync(file, "r"), { size } = fstatSync(fd), take = (at, n) => { const b = Buffer.allocUnsafe(n); readSync(fd, b, 0, n, at); return b; };
  try {
    for (let at = 0; at < size; ) {
      const n = take(at, 4).readUInt32BE(0), head = new Reader(take(at + 4, n));
      let type = "", long = 0;
      head.each((f) => { if (f === 1) { const r = head.sub(); type = r.b.toString("utf8", r.at, r.end); return 1; } if (f === 3) { long = head.int(); return 1; } });
      if (type === "OSMData") {
        const blob = new Reader(take(at + 4 + n, long));
        let raw = null;
        blob.each((f) => { if (f === 1 || f === 3) { const r = blob.sub(), part = r.b.subarray(r.at, r.end); raw = f === 3 ? inflateSync(part) : part; return 1; } });
        if (!raw) throw new Error("This map file is packed in a way that can't be read here. Use a .osm.pbf file with zlib packing.");
        yield raw;
      }
      at += 4 + n + long;
    }
  } finally { closeSync(fd); }
}

/** Understands the same questions the free service is asked, such as way["natural"~"^(water|wood)$"]. */
export function matcher(question) {
  const type = question.match(/^\w+/)[0], rules = [...question.matchAll(/\["([^"]+)"(?:(=|~)"([^"]*)")?\]/g)].map(([, k, how, v]) => (!how ? (t) => t[k] !== undefined : how === "=" ? (t) => t[k] === v : ((x) => (t) => t[k] !== undefined && x.test(t[k]))(new RegExp(v))));
  return { type, test: (t) => rules.every((r) => r(t)) };
}

/** Answers lists of questions about a box of [south, west, north, east], in the same form as the free service. The coastline can come from a larger box. */
export function readExtract(file, lists, [south, west, north, east], coast = [south, west, north, east]) {
  const asked = lists.map((l) => l.map(matcher)), wants = (type, t) => asked.map((l, i) => (l.some((m) => m.type === type && m.test(t)) ? i : -1)).filter((i) => i >= 0);
  const out = lists.map(() => []), relations = [], members = new Set();
  const open = (raw) => {
    const r = new Reader(raw), words = [], groups = [];
    let grain = 100, lat0 = 0, lon0 = 0;
    r.each((f) => {
      if (f === 1) { const s = r.sub(); s.each((g) => { if (g === 1) { const w = s.sub(); words.push([w.at, w.end]); return 1; } }); return 1; }
      if (f === 2) { groups.push(r.sub()); return 1; }
      if (f === 17) { grain = r.int(); return 1; }
      if (f === 19) { lat0 = r.int(); return 1; }
      if (f === 20) { lon0 = r.int(); return 1; }
    });
    const word = (i) => { const w = words[i]; return typeof w === "string" ? w : (words[i] = raw.toString("utf8", w[0], w[1])); };
    return { groups, word, lat: (v) => (lat0 + grain * v) / 1e9, lon: (v) => (lon0 + grain * v) / 1e9 };
  };
  const tagsOf = (keys, vals, word) => { const t = {}; keys.forEach((k, i) => (t[word(k)] = word(vals[i]))); return t; };

  // Relations come last in the file, but say which ways are needed, so they are read first.
  for (const raw of blocks(file)) {
    const { groups, word } = open(raw);
    for (const g of groups) g.each((f) => {
      if (f !== 4) return;
      const r = g.sub();
      let id = 0, keys = [], vals = [], roles = [], refs = [], types = [];
      r.each((k) => { if (k === 1) id = r.int(); else if (k === 2) keys = r.list(); else if (k === 3) vals = r.list(); else if (k === 8) roles = r.list(); else if (k === 9) refs = r.list((x) => x.signed()); else if (k === 10) types = r.list(); else return; return 1; });
      const tags = tagsOf(keys, vals, word), lists = wants("relation", tags);
      if (!lists.length) return 1;
      let ref = 0;
      const parts = refs.map((d, i) => ({ type: ["node", "way", "relation"][types[i]], ref: (ref += d), role: word(roles[i]) }));
      for (const m of parts) if (m.type === "way") members.add(m.ref);
      relations.push({ lists, e: { type: "relation", id, tags, members: parts } });
      return 1;
    });
  }

  // Points are sorted by id, so a way's points can be found by halving.
  let ids = new Float64Array(1 << 22), lats = new Float64Array(1 << 22), lons = new Float64Array(1 << 22), n = 0;
  const point = (id, lat, lon) => {
    if (n === ids.length) [ids, lats, lons] = [ids, lats, lons].map((a) => { const b = new Float64Array(a.length * 2); b.set(a); return b; });
    ids[n] = id; lats[n] = lat; lons[n++] = lon;
  };
  const find = (id) => { let a = 0, b = n - 1; while (a <= b) { const m = (a + b) >> 1; if (ids[m] < id) a = m + 1; else if (ids[m] > id) b = m - 1; else return { lat: lats[m], lon: lons[m] }; } return null; };
  const touches = (line, [south, west, north, east]) => { let s = 90, w = 180, u = -90, e = -180; for (const p of line) if (p) { s = Math.min(s, p.lat); u = Math.max(u, p.lat); w = Math.min(w, p.lon); e = Math.max(e, p.lon); } return s <= north && u >= south && w <= east && e >= west; };
  const kept = new Map();
  for (const raw of blocks(file)) {
    const { groups, word, lat, lon } = open(raw);
    for (const g of groups) g.each((f) => {
      if (f === 2) {
        const r = g.sub();
        let di = [], da = [], dl = [], kv = [];
        r.each((k) => { if (k === 1) di = r.list((x) => x.signed()); else if (k === 8) da = r.list((x) => x.signed()); else if (k === 9) dl = r.list((x) => x.signed()); else if (k === 10) kv = r.list(); else return; return 1; });
        let id = 0, a = 0, o = 0, t = 0;
        for (let i = 0; i < di.length; i++) {
          id += di[i]; a += da[i]; o += dl[i];
          const y = lat(a), x = lon(o);
          point(id, y, x);
          if (!kv.length) continue;
          const from = t;
          while (kv[t]) t += 2;
          if (t > from && y >= south && y <= north && x >= west && x <= east) { const tags = {}; for (let j = from; j < t; j += 2) tags[word(kv[j])] = word(kv[j + 1]); for (const l of wants("node", tags)) out[l].push({ type: "node", id, lat: y, lon: x, tags }); }
          t++;
        }
        return 1;
      }
      if (f === 3) {
        const r = g.sub();
        let id = 0, keys = [], vals = [], refs = null;
        r.each((k) => { if (k === 1) id = r.int(); else if (k === 2) keys = r.list(); else if (k === 3) vals = r.list(); else if (k === 8) refs = r.sub(); else return; return 1; });
        const needed = members.has(id);
        if ((!needed && !keys.length) || !refs) return 1;
        const tags = tagsOf(keys, vals, word), lists = wants("way", tags);
        if (!needed && !lists.length) return 1;
        const line = [], nodes = [];
        for (let ref = 0; refs.at < refs.end; ) { nodes.push((ref += refs.signed())); line.push(find(ref)); }
        if (needed) kept.set(id, line);
        if (lists.length && touches(line, tags.natural === "coastline" ? coast : [south, west, north, east])) for (const l of lists) out[l].push({ type: "way", id, tags, nodes, geometry: line });
        return 1;
      }
    });
  }
  for (const { lists, e } of relations) {
    for (const m of e.members) if (m.type === "way") m.geometry = kept.get(m.ref) ?? [];
    if (e.members.some((m) => m.geometry && touches(m.geometry, [south, west, north, east]))) for (const l of lists) out[l].push(e);
  }
  return out;
}
