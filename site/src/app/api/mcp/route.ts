import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { SITE, type Listed } from "@/lib/brand";
import { type Job, promptFor } from "@/lib/prompts";

// A read-only MCP server. It answers from the files in this repo, so it needs no keys and stores nothing.
type Facts = Record<string, { name?: string; year?: string; architect?: string; wikidata?: string; height?: number }>;
const read = async <T>(path: string) => JSON.parse(await readFile(join(process.cwd(), "public/places", path), "utf8")) as T;
const places = () => read<Listed[]>("index.json");
const find = async (id: unknown) => { const p = (await places()).find((q) => q.id === id); if (!p) throw new Error(`No place "${String(id).slice(0, 60)}". Call list_places for the ids.`); return p; };
const place = { type: "string", description: "Place id, such as us/chicago" };

const TOOLS = [
  { name: "list_places", description: "Every city and national park on OpenCities, with ids and data links.", inputSchema: { type: "object", properties: {} } },
  { name: "find_buildings", description: "Search a place's buildings by name. Returns map ids and known facts.", inputSchema: { type: "object", properties: { place, query: { type: "string", description: "Part of a building's name" } }, required: ["place", "query"] } },
  { name: "find_work", description: "Named buildings in a place that nobody has improved yet, tallest first. Good first contributions.", inputSchema: { type: "object", properties: { place }, required: ["place"] } },
  { name: "how_to_contribute", description: "Step-by-step instructions for adding a place, area, building, business or style change.", inputSchema: { type: "object", properties: { job: { type: "string", enum: ["place", "area", "building", "business", "style"] }, place: { ...place, description: "Place id, for anything inside an existing place" }, subject: { type: "string", description: "What to add or improve, such as Willis Tower" } }, required: ["job"] } },
] as const;

async function call(name: string, a: Record<string, unknown>) {
  if (name === "list_places") return (await places()).map((p) => ({ ...p, data: `${SITE}/places/${p.id}/`, view: `${SITE}/?place=${p.id}` }));
  if (name === "how_to_contribute") {
    const jobs: Job[] = ["place", "area", "building", "business", "style"];
    if (!jobs.includes(a.job as Job)) throw new Error(`"job" must be one of ${jobs.join(", ")}.`);
    return promptFor(a.job as Job, { place: a.place ? await find(a.place) : undefined, subject: typeof a.subject === "string" ? a.subject.slice(0, 200) : undefined });
  }
  if (name !== "find_buildings" && name !== "find_work") throw new Error(`No tool called ${name}.`);
  const p = await find(a.place), facts = await read<Facts>(`${p.id}/facts.json`), edits = await read<{ buildings: Record<string, unknown> }>(`${p.id}/edits.json`);
  const rows = Object.entries(facts).filter(([, f]) => f.name).map(([id, f]) => ({ id, ...f, improved: id in edits.buildings, view: `${SITE}/?place=${p.id}&building=${id}` }));
  if (name === "find_work") return rows.filter((r) => !r.improved).sort((x, y) => (y.height ?? 0) - (x.height ?? 0)).slice(0, 20);
  const q = String(a.query ?? "").toLowerCase().trim();
  if (!q) throw new Error("\"query\" is empty.");
  return rows.filter((r) => r.name!.toLowerCase().includes(q)).slice(0, 20);
}

type Message = { jsonrpc?: string; id?: string | number | null; method?: string; params?: { name?: string; arguments?: Record<string, unknown>; protocolVersion?: string } };
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, accept, authorization, mcp-protocol-version, mcp-session-id", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];

async function answer(m: Message) {
  if (m?.id === undefined || m.id === null) return null;
  const reply = (result: unknown) => ({ jsonrpc: "2.0", id: m.id, result });
  switch (m.method) {
    case "initialize": return reply({ protocolVersion: VERSIONS.includes(m.params?.protocolVersion ?? "") ? m.params!.protocolVersion : VERSIONS[1], capabilities: { tools: {} }, serverInfo: { name: "opencities", version: "0.1.0" }, instructions: "OpenCities is an open-source 3D map of real cities and national parks. Use find_work and how_to_contribute to help someone contribute. Building facts come from open map data and may be incomplete." });
    case "ping": return reply({});
    case "tools/list": return reply({ tools: TOOLS });
    case "tools/call":
      try {
        const out = await call(m.params?.name ?? "", m.params?.arguments ?? {});
        return reply({ content: [{ type: "text", text: typeof out === "string" ? out : JSON.stringify(out, null, 1) }] });
      } catch (e) { return reply({ content: [{ type: "text", text: (e as Error).message }], isError: true }); }
    default: return { jsonrpc: "2.0", id: m.id, error: { code: -32601, message: "Method not found" } };
  }
}

export async function POST(request: Request) {
  const text = await request.text();
  if (text.length > 20_000) return new Response(null, { status: 413, headers: cors });
  let body: Message;
  try { body = JSON.parse(text); } catch { return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400, headers: cors }); }
  if (Array.isArray(body) || typeof body !== "object" || !body) return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Send one message at a time" } }, { status: 400, headers: cors });
  const out = await answer(body);
  return out ? Response.json(out, { headers: cors }) : new Response(null, { status: 202, headers: cors });
}
export const OPTIONS = () => new Response(null, { status: 204, headers: cors });
export const GET = () => new Response("This is an MCP server. Connect to it from Claude Code, Codex, Antigravity, Grok Build or any other agent.", { status: 405, headers: { ...cors, Allow: "POST" } });
