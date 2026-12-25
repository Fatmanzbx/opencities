// Polite requests to free public services: retried with a pause, and kept on disk so a second run asks for nothing.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const AGENT = "3d-city-builder/0.1";
export const cacheDir = process.env.OPENCITIES_CACHE ?? join(process.cwd(), ".cache");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** For commands that read something again: answers kept longer than this, in milliseconds, are asked for anew. */
export const RECENT = 12 * 3600 * 1000;

/** `range` is [first byte, how many], for a piece of a very large file. `headers` is called before each request, for a server that wants a pass. */
export async function getBytes(url, { body, type = "application/x-www-form-urlencoded", tries = 4, timeout = 200_000, maxAge = Infinity, range, headers } = {}) {
  const file = join(cacheDir, createHash("sha256").update(url + (body ?? "") + (range ? ` ${range}` : "")).digest("hex").slice(0, 32));
  if (existsSync(file) && Date.now() - statSync(file).mtimeMs < maxAge) return readFileSync(file);
  let last, asked = 0;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { method: body ? "POST" : "GET", body, headers: { "User-Agent": AGENT, ...(await headers?.()), ...(body && { "Content-Type": type }), ...(range && { Range: `bytes=${range[0]}-${range[0] + range[1] - 1}` }) }, signal: AbortSignal.timeout(timeout) });
      // Without this, a server that ignores the range would send the whole file.
      if (range && r.ok && r.status !== 206) { await r.body?.cancel(); throw new Error(`${new URL(url).host} can't send part of a file`); }
      if (r.ok) {
        const bytes = Buffer.from(await r.arrayBuffer());
        // The query service reports some failures inside a normal answer, so those are never kept.
        if (!(body && /"remark": "runtime error/.test(bytes.subarray(-400).toString()))) { mkdirSync(cacheDir, { recursive: true }); writeFileSync(file, bytes); }
        return bytes;
      }
      last = new Error(`${new URL(url).host} answered ${r.status}`);
      if (r.status !== 429 && r.status < 500) break;
      // Some services say how long to stay away. Asking sooner only starts the wait again.
      asked = Math.min(90, Number(r.headers.get("retry-after")) || 0) * 1000;
    } catch (e) { last = e; }
    if (i + 1 < tries) await wait(Math.max(4000 * (i + 1), asked && asked + 1000));
  }
  throw last;
}
export const getJson = async (url, options) => JSON.parse((await getBytes(url, options)).toString("utf8"));

const SERVERS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"];
/** Asks OpenStreetMap's query service, moving to a second server if the first is busy, and waiting longer each time both are. */
export async function overpass(query, { rounds = 6, maxAge } = {}) {
  const body = new URLSearchParams({ data: query }).toString();
  let last;
  for (let round = 0; round < rounds; round++) {
    if (round) {
      const pause = Math.min(240, 30 * 2 ** (round - 1));
      console.log(`The free map service is busy. Trying again in ${pause} seconds...`);
      await wait(pause * 1000);
    }
    for (const server of SERVERS) {
      try {
        const answer = await getJson(server, { body, tries: 2, maxAge });
        if (/runtime error/i.test(answer.remark ?? "")) throw new Error(answer.remark);
        return answer.elements;
      } catch (e) { last = e; }
    }
  }
  throw new Error(`OpenStreetMap's query service is busy (${last.message}). Try again in a few minutes.`);
}
