"use client";
import type { Picked } from "opencities/engine";
import { type Listed, SITE } from "@/lib/brand";
import { contributePrompt, usePrompt } from "@/lib/prompts";
import { Copy, Share } from "./copy";

const H = ({ children }: { children: React.ReactNode }) => <h2 className="text-[2.5rem] leading-none max-sm:text-[2rem]">{children}</h2>;

/** Both pages are the same: copy one prompt, paste it into your agent. */
const Prompt = ({ title, text }: { title: string; text: string }) => (
  <>
    <H>{title}</H>
    <p className="text-lg">Paste this into Claude Code, Codex, Antigravity, Grok Build or any coding agent.</p>
    <Copy label="Copy prompt" text={text} />
  </>
);
/** Names no city unless someone searched for a missing one, so adding and improving both stay open. */
export const ContributePanel = ({ subject }: { subject: string }) => <Prompt title={subject ? `Build ${subject}` : "Contribute to the map"} text={contributePrompt({ subject: subject && `add ${subject}` })} />;
export const UsePanel = ({ place }: { place: Listed }) => <Prompt title="Use in my project" text={usePrompt(place)} />;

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
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0"><H>{name ?? "Unnamed building"}</H></div>
          <Share url={`${SITE}/${place.id}?building=${id}`} title={`${name ?? "A building"} in ${place.name}`} />
        </div>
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
      <p>Copy the prompt and paste it into your coding agent.</p>
      <Copy fold label="Improve this building" text={contributePrompt({ place, building: { id, name, at: picked.at } })} />
      {edit?.notes && <p>{edit.notes}</p>}
      <p className="flex flex-wrap gap-x-5 gap-y-1">
        <Out href={`https://www.openstreetmap.org/${id[0] === "w" ? "way" : "relation"}/${id.slice(1)}`}>OpenStreetMap</Out>
        {web(f.website) && <Out href={web(f.website)!}>Website</Out>}
        {f.wikidata && /^Q\d+$/.test(f.wikidata) && <Out href={`https://www.wikidata.org/wiki/${f.wikidata}`}>Wikidata</Out>}
        {edit?.shapeSources?.map((u) => <Out key={u} href={u}>Shape: {new URL(u).hostname.replace("www.", "")}</Out>)}
      </p>
    </>
  );
}

const Out = ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} target="_blank" rel="noopener noreferrer" className="font-medium text-link underline">{children}</a>;
const Rows = ({ rows }: { rows: [string, string | undefined][] }) => {
  const known = rows.filter(([, v]) => v);
  return known.length ? <dl className="grid grid-cols-2 gap-2">{known.map(([k, v]) => <div key={k} className="rounded-lg bg-surface px-4 py-2.5"><dt className="text-muted">{k}</dt><dd className="text-lg leading-snug font-semibold first-letter:uppercase">{v}</dd></div>)}</dl> : null;
};
