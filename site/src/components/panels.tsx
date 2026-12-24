"use client";
import { useState } from "react";
import type { CityView, Picked } from "opencities/engine";
import type { Listed } from "@/lib/brand";
import { REPO, SITE } from "@/lib/brand";
import { embedCode, type Job, MCP, promptFor, usePrompt } from "@/lib/prompts";
import { Copy } from "./copy";

const JOBS: { job: Job; name: string; hint: string; example: string }[] = [
  { job: "place", name: "A city or park", hint: "Which one?", example: "Portland, Maine" },
  { job: "area", name: "An area", hint: "Which neighborhood, campus or street?", example: "Millennium Park" },
  { job: "building", name: "A building", hint: "Which building?", example: "Willis Tower" },
  { job: "business", name: "A business", hint: "Which business?", example: "Your favorite cafe" },
  { job: "style", name: "The look", hint: "What should look better?", example: "Water that reflects the sky" },
];
const field = "min-h-12 w-full rounded-lg border border-line bg-page px-4 placeholder:text-muted";
const H = ({ children }: { children: React.ReactNode }) => <h2 className="text-[2.5rem] leading-none">{children}</h2>;
const Tabs = <T extends string>({ all, now, pick, label }: { all: { id: T; name: string }[]; now: T; pick: (t: T) => void; label: string }) => (
  <div role="group" aria-label={label} className="flex flex-wrap gap-2">
    {all.map((t) => <button key={t.id} aria-pressed={t.id === now} onClick={() => pick(t.id)} className={`min-h-11 rounded-lg border px-4 font-medium ${t.id === now ? "border-ink bg-ink text-page" : "border-line hover:border-ink"}`}>{t.name}</button>)}
  </div>
);

export function AddPanel({ place, first = "" }: { place: Listed; first?: string }) {
  const [job, setJob] = useState<Job>("place"), [subject, setSubject] = useState(first);
  const now = JOBS.find((j) => j.job === job)!;
  return (
    <>
      <H>{first ? `Build ${first}` : "Add to the map"}</H>
      <Tabs label="What to add" all={JOBS.map((j) => ({ id: j.job, name: j.name }))} now={job} pick={(j) => { setJob(j); setSubject(""); }} />
      <label className="grid gap-1.5 font-medium">{now.hint}{job !== "place" && job !== "style" && ` In ${place.name}`}
        <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={now.example} maxLength={120} className={field} />
      </label>
      {job === "place" && <p className="text-muted">Any country. Towns of 5,000 people or more, college towns, and national parks.</p>}
      <Copy label="Copy the prompt" text={promptFor(job, { place, subject })} />
      <Steps />
    </>
  );
}

const Steps = () => (
  <ol className="grid list-decimal gap-1.5 pl-6 marker:font-semibold">
    <li>Paste it into Claude Code, Codex, Antigravity, Grok Build or any coding agent.</li>
    <li>Your AI sets everything up, builds and checks its work.</li>
    <li>Look at the result, then let it open a pull request.</li>
  </ol>
);

export function UsePanel({ place }: { place: Listed }) {
  const [way, setWay] = useState<"ai" | "embed" | "data" | "mcp">("ai"), [idea, setIdea] = useState("");
  const base = `/places/${place.id}`;
  return (
    <>
      <H>Use {place.name} in your project</H>
      <Tabs label="How to use it" all={[{ id: "ai", name: "Prompt" }, { id: "mcp", name: "MCP" }, { id: "embed", name: "Code" }, { id: "data", name: "Data" }]} now={way} pick={setWay} />
      {way === "ai" && (
        <>
          <label className="grid gap-1.5 font-medium">What are you building?
            <input value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="A walking tour app" maxLength={160} className={field} />
          </label>
          <Copy label="Copy the prompt" text={usePrompt(place, idea)} />
        </>
      )}
      {way === "embed" && <><p>Your agent can drop this into any web page. No key and no sign-up.</p><Copy open label="Copy the code" text={embedCode(place.id)} /></>}
      {way === "data" && (
        <>
          <ul className="grid gap-2">
            {[["scene.json", "Buildings, streets, water and hills"], ["facts.json", "Names, years, architects and links"], ["edits.json", "What contributors added, with sources"], ["place.json", "Location, credits and licenses"]].map(([f, what]) => (
              <li key={f}><a href={`${base}/${f}`} download className="block rounded-lg border border-line px-4 py-3 hover:border-ink"><b className="block font-semibold text-link underline">{f}</b>{what}</a></li>
            ))}
          </ul>
          <p>Or take everything: <a href={REPO} target="_blank" rel="noopener noreferrer" className="font-medium text-link underline">clone the repo</a>.</p>
        </>
      )}
      {way === "mcp" && (
        <>
          <p>Let your agent look up cities and find things to build. It is free and read-only.</p>
          <Copy label="Copy the prompt" text={MCP.prompt} />
          <p>Paste it into Claude Code, Codex, Antigravity, Grok Build or any coding agent, and it connects itself.</p>
        </>
      )}
      <p className="text-muted">Free for any project, commercial too. Keep the credit line, and share improvements to the city data.</p>
    </>
  );
}

const KNOWN = ["Nothing known yet", "Little known", "Several facts known", "Checked by a contributor"];
const words = (s: string) => s.replaceAll("_", " ");
const web = (u?: string) => (u && /^https?:\/\//.test(u) ? u : undefined);

export function PickedPanel({ picked, place }: { picked: Picked; place: Listed }) {
  if (picked.type === "business") {
    const b = picked.business;
    return (
      <>
        <H>{b.name}</H>
        <Rows rows={[["Type", b.category], ["Address", b.address], ["Hours", b.hours], ["Checked", b.checked]]} />
        <p className="flex flex-wrap gap-x-5"><Out href={b.website}>Website</Out><Out href={b.source}>Source</Out></p>
      </>
    );
  }
  const { facts: f, edit, id } = picked, name = edit?.name ?? f.name, given = edit?.facts ?? {};
  const known: Record<string, string | undefined> = { height: f.height ? `${Math.round(f.height)} m` : undefined, floors: f.floors ? String(f.floors) : undefined, year: f.year, architect: f.architect, use: f.use && words(f.use) };
  // Checked facts first, each with its source.
  const rows = [...Object.entries(given).map(([k, v]) => ({ k, v: `${v.value}${k === "height" ? " m" : ""}`, from: v })), ...Object.entries(known).filter(([k, v]) => v && !(k in given)).map(([k, v]) => ({ k, v: v!, from: undefined }))];
  return (
    <>
      <div className="grid gap-1">
        <H>{name ?? "Unnamed building"}</H>
        <p className="text-muted">{edit ? <>Checked by <Out href={`https://github.com/${encodeURIComponent(edit.by)}`}>{edit.by}</Out></> : KNOWN[picked.known]}</p>
      </div>
      {rows.length > 0 && (
        <dl className="divide-y divide-line border-y border-line">
          {rows.map(({ k, v, from }) => (
            <div key={k} className="flex items-baseline gap-3 py-2">
              <dt className="label w-24 shrink-0 text-muted capitalize">{k === "year" ? "Built" : k}</dt>
              <dd className="min-w-0 flex-1 leading-snug font-semibold first-letter:uppercase">{v}</dd>
              {from && <dd className="shrink-0 text-base" title={`Checked ${from.checked}`}><Out href={from.source}>Source</Out></dd>}
            </div>
          ))}
        </dl>
      )}
      <Copy label={rows.length ? "Improve this building" : "Tell its story"} text={promptFor("building", { place, building: { id, name, at: picked.at } })} />
      <p className="-mt-1.5 text-muted">Copies a prompt for Claude Code, Codex, Antigravity, Grok Build or any coding agent.</p>
      {edit?.notes && <p>{edit.notes}</p>}
      <p className="flex flex-wrap gap-x-5 gap-y-1">
        <Out href={`https://www.openstreetmap.org/${id[0] === "w" ? "way" : "relation"}/${id.slice(1)}`}>OpenStreetMap</Out>
        {web(f.website) && <Out href={web(f.website)!}>Website</Out>}
        {f.wikidata && /^Q\d+$/.test(f.wikidata) && <Out href={`https://www.wikidata.org/wiki/${f.wikidata}`}>Wikidata</Out>}
        {edit?.shapeSources?.map((u) => <Out key={u} href={u}>Shape: {new URL(u).hostname.replace("www.", "")}</Out>)}
      </p>
      <Copy small label="Copy a link to this building" text={`${SITE}/${place.id}?building=${id}`} />
    </>
  );
}

const LEGEND = [["#ff7a3d", "Nothing known"], ["#ffc93c", "Little known"], ["#5aa9ff", "Several facts"], ["#2fbf71", "Checked"]];
/** Good first buildings: well known, tall, and not improved yet. */
export function HelpPanel({ place, city, onPick }: { place: Listed; city: CityView | null; onPick: (id: string) => void }) {
  const open = city ? Object.entries(city.facts).filter(([id, f]) => f.name && !city.edits.buildings[id]).sort(([, a], [, b]) => Number(Boolean(b.wikidata)) - Number(Boolean(a.wikidata)) || (b.height ?? 0) - (a.height ?? 0)).slice(0, 5) : [];
  const missing = (f: CityView["facts"][string]) => { const m = [!f.year && "year", !f.architect && "architect", !f.floors && "floors"].filter(Boolean); return m.length ? `Needs ${m.join(", ")}` : "Needs sources and a better shape"; };
  return (
    <>
      <H>Help fix {place.name}</H>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-1">{LEGEND.map(([c, t]) => <li key={t} className="flex items-center gap-2.5"><i className="size-3 shrink-0 rounded-full" style={{ background: c }} />{t}</li>)}</ul>
      <h3 className="label text-muted">Good ones to start with</h3>
      <ol className="grid gap-2">
        {open.map(([id, f]) => (
          <li key={id}><button onClick={() => onPick(id)} className="flex min-h-14 w-full items-center justify-between gap-3 rounded-lg border border-line px-4 py-2 text-left hover:border-ink">
            <span className="min-w-0"><b className="block truncate text-lg leading-tight font-semibold">{f.name}</b><span className="label block truncate text-muted">{missing(f)}</span></span>
            <span aria-hidden className="text-xl">→</span>
          </button></li>
        ))}
      </ol>
      <p className="text-muted">Or click any orange or yellow building on the map.</p>
    </>
  );
}
const Out = ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} target="_blank" rel="noopener noreferrer" className="font-medium text-link underline">{children}</a>;
const Rows = ({ rows }: { rows: [string, string | undefined][] }) => {
  const known = rows.filter(([, v]) => v);
  return known.length ? <dl className="grid grid-cols-2 gap-2">{known.map(([k, v]) => <div key={k} className="rounded-lg bg-surface px-4 py-2.5"><dt className="text-muted">{k}</dt><dd className="text-lg leading-snug font-semibold first-letter:uppercase">{v}</dd></div>)}</dl> : null;
};
