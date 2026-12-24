"use client";
import { useState } from "react";
import type { Picked } from "opencities/engine";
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
const field = "min-h-12 w-full rounded-xl border-2 border-line bg-page px-4 placeholder:text-muted";
const H = ({ children }: { children: React.ReactNode }) => <h2 className="text-3xl leading-tight font-extrabold tracking-tight">{children}</h2>;
const Tabs = <T extends string>({ all, now, pick, label }: { all: { id: T; name: string }[]; now: T; pick: (t: T) => void; label: string }) => (
  <div role="group" aria-label={label} className="flex flex-wrap gap-2">
    {all.map((t) => <button key={t.id} aria-pressed={t.id === now} onClick={() => pick(t.id)} className={`min-h-11 rounded-full border-2 px-4 font-bold ${t.id === now ? "border-navy bg-navy text-white dark:border-sky dark:bg-sky dark:text-navy" : "border-line hover:border-sky"}`}>{t.name}</button>)}
  </div>
);

export function AddPanel({ place }: { place: Listed }) {
  const [job, setJob] = useState<Job>("place"), [subject, setSubject] = useState("");
  const now = JOBS.find((j) => j.job === job)!;
  return (
    <>
      <H>Add to the map</H>
      <Tabs label="What to add" all={JOBS.map((j) => ({ id: j.job, name: j.name }))} now={job} pick={(j) => { setJob(j); setSubject(""); }} />
      <label className="grid gap-1.5 font-bold">{now.hint}{job !== "place" && job !== "style" && ` In ${place.name}`}
        <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={now.example} maxLength={120} className={field} />
      </label>
      {job === "place" && <p className="text-muted">Any country. Towns of 5,000 people or more, college towns, and national parks.</p>}
      <Copy label="Copy the prompt" text={promptFor(job, { place, subject })} />
      <Steps />
    </>
  );
}

const Steps = () => (
  <ol className="grid list-decimal gap-1.5 pl-6 marker:font-extrabold">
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
          <label className="grid gap-1.5 font-bold">What are you building?
            <input value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="A walking tour app" maxLength={160} className={field} />
          </label>
          <Copy label="Copy the prompt" text={usePrompt(place, idea)} />
        </>
      )}
      {way === "embed" && <><p>Your agent can drop this into any web page. No key and no sign-up.</p><Copy label="Copy the code" text={embedCode(place.id)} /></>}
      {way === "data" && (
        <>
          <ul className="grid gap-2">
            {[["scene.json", "Buildings, streets, water and hills"], ["facts.json", "Names, years, architects and links"], ["edits.json", "What contributors added, with sources"], ["place.json", "Location, credits and licenses"]].map(([f, what]) => (
              <li key={f}><a href={`${base}/${f}`} download className="block rounded-xl bg-surface px-4 py-3 hover:brightness-95"><b className="block font-extrabold text-link underline">{f}</b>{what}</a></li>
            ))}
          </ul>
          <p>Or take everything: <a href={REPO} target="_blank" rel="noopener noreferrer" className="font-bold text-link underline">clone the repo</a>.</p>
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
  const { facts: f, edit, id } = picked, name = edit?.name ?? f.name;
  const checked = Object.entries(edit?.facts ?? {});
  const has = new Set(checked.map(([k]) => k));
  const open: [string, string | undefined][] = [["Height", !has.has("height") && f.height ? `${Math.round(f.height)} m` : undefined], ["Floors", !has.has("floors") && f.floors ? String(f.floors) : undefined], ["Built", has.has("year") ? undefined : f.year], ["Architect", has.has("architect") ? undefined : f.architect], ["Use", !has.has("use") && f.use ? words(f.use) : undefined]];
  const osm = `https://www.openstreetmap.org/${id[0] === "w" ? "way" : "relation"}/${id.slice(1)}`;
  return (
    <>
      <div className="grid gap-1">
        <H>{name ?? "Unnamed building"}</H>
        <p className="text-muted">{KNOWN[picked.known]}</p>
      </div>
      {checked.length > 0 && (
        <dl className="grid gap-2">
          {checked.map(([k, v]) => <div key={k} className="rounded-xl bg-surface px-4 py-2.5"><dt className="text-muted capitalize">{k}</dt><dd className="text-xl font-extrabold">{v.value}{k === "height" ? " m" : ""}</dd><dd><Out href={v.source}>Source</Out>, checked {v.checked}</dd></div>)}
        </dl>
      )}
      <Rows rows={open} />
      <p className="flex flex-wrap gap-x-5">
        <Out href={osm}>On OpenStreetMap</Out>
        {web(f.website) && <Out href={web(f.website)!}>Website</Out>}
        {f.wikidata && /^Q\d+$/.test(f.wikidata) && <Out href={`https://www.wikidata.org/wiki/${f.wikidata}`}>Wikidata</Out>}
      </p>
      {edit?.shapeSources?.length ? <p>Shape from {edit.shapeSources.map((s, i) => <span key={s}>{i > 0 && ", "}<Out href={s}>{new URL(s).hostname.replace("www.", "")}</Out></span>)}</p> : null}
      {edit?.notes && <p className="text-muted">{edit.notes}</p>}
      {edit && <p>Improved by <Out href={`https://github.com/${encodeURIComponent(edit.by)}`}>{edit.by}</Out></p>}
      <h3 className="mt-2 text-xl font-extrabold">Improve this building</h3>
      <Copy label="Copy the prompt" text={promptFor("building", { place, building: { id, name, at: picked.at } })} />
      <p>Paste it into Claude Code, Codex, Antigravity, Grok Build or any coding agent.</p>
      <Copy small label="Copy a link to this building" text={`${SITE}/?place=${place.id}&building=${id}`} />
    </>
  );
}
const Out = ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} target="_blank" rel="noopener noreferrer" className="font-bold text-link underline">{children}</a>;
const Rows = ({ rows }: { rows: [string, string | undefined][] }) => {
  const known = rows.filter(([, v]) => v);
  return known.length ? <dl className="grid grid-cols-2 gap-2">{known.map(([k, v]) => <div key={k} className="rounded-xl bg-surface px-4 py-2.5"><dt className="text-muted">{k}</dt><dd className="text-lg leading-snug font-extrabold first-letter:uppercase">{v}</dd></div>)}</dl> : null;
};
