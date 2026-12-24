"use client";
import { useEffect, useState } from "react";
import type { Picked } from "opencities/engine";
import { nowIn, openNow, readHours } from "opencities/hours";
import { type About, aboutBuilding } from "@/lib/about";
import { type Listed, SITE } from "@/lib/brand";
import { T, useText } from "./text";
import type { Key } from "@/lib/language";
import { contributePrompt, usePrompt } from "@/lib/prompts";
import WORDS from "@/i18n/en.json";
import { Copy, Share } from "./copy";
import { Hours, useOpen } from "./hours";
import { Exa, useFound } from "./more";
import { KINDS } from "./walk";
import { Challenge } from "./challenge";

const H = ({ children }: { children: React.ReactNode }) => <h2 className="text-[2.5rem] leading-none max-sm:text-[2rem]">{children}</h2>;

/** Both pages are the same: copy one prompt, paste it into your agent. */
const Prompt = ({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) => {
  const { t } = useText();
  return <>
    <H>{title}</H>
    {children}
    <p className="text-lg">{t("paste")}</p>
    <Copy label={t("copy.prompt")} text={text} />
  </>;
};
/** Names no city unless someone searched for a missing one, so adding and improving both stay open. */
export const ContributePanel = ({ subject, places }: { subject: string; places: Listed[] }) => { const text = useText(); return <Prompt title={subject ? text.t("build.title", { name: subject }) : text.t("contribute")} text={contributePrompt(text, { missing: subject })}><Challenge places={places} /></Prompt>; };
export const UsePanel = ({ place }: { place: Listed }) => { const text = useText(); return <Prompt title={text.t("use")} text={usePrompt(text, place)} />; };

const ORDER = ["year", "architect", "style", "height", "floors", "heritage", "named", "renovated", "material"], FACTS = new Set([...ORDER, "use", "address", "elevation"]), SOME = 5;
const words = (s: string) => s.replaceAll("_", " ");
const web = (u?: string) => (u && /^https?:\/\//.test(u) ? u : undefined);

export function PickedPanel({ picked, place }: { picked: Picked; place: Listed }) {
  const text = useText(), { t } = text;
  if (picked.type === "business") {
    const b = picked.business;
    return (
      <>
        <H>{b.name}</H>
        <Rows rows={[[t("fact.type"), b.category], [t("fact.address"), b.address], [t("fact.hours"), b.hours], [t("fact.checked"), b.checked]]} />
        <p className="flex flex-wrap gap-x-5"><Out href={b.website}>{t("fact.website")}</Out><Out href={b.source}>{t("fact.source")}</Out></p>
      </>
    );
  }
  if (picked.type === "sight") return <Wild key={picked.id} picked={picked} place={place} />;
  return <Building key={picked.id} picked={picked} place={place} />;
}

type Row = { k: string; v: string; from?: { source: string; checked: string } };
const Known = ({ rows }: { rows: Row[] }) => {
  const { t } = useText();
  return (
    <dl className="divide-y divide-line border-y border-line">
      {rows.map(({ k, v, from }) => (
        <div key={k} className="flex items-baseline gap-3 py-2">
          <dt className="label w-24 shrink-0 text-muted capitalize">{FACTS.has(k) ? t(`fact.${k}` as Key) : k}</dt>
          <dd className="min-w-0 flex-1 leading-snug font-semibold wrap-anywhere first-letter:uppercase">{v}</dd>
          {from && <dd className="shrink-0 text-base" title={t("fact.when", { date: from.checked })}><Out href={from.source}>{t("fact.source")}</Out></dd>}
        </div>
      ))}
    </dl>
  );
};
const Story = ({ lang, text, url }: { lang: string; text: string; url: string }) => (
  <div className="grid gap-1">
    <p lang={lang} className="text-lg leading-snug">{text}</p>
    <p className="text-[15px] text-muted"><T k="story.from" links={{ a: url, b: "https://creativecommons.org/licenses/by-sa/4.0/" }} /></p>
  </div>
);

/** The page of a park's peak or waterfall, laid out like a building's. */
function Wild({ picked: { id, sight: s }, place }: { picked: Extract<Picked, { type: "sight" }>; place: Listed }) {
  const text = useText(), { t, language } = text, [about, setAbout] = useState<About | null>(null), found = useFound(place.id, id, Boolean(about));
  useEffect(() => { let here = true; void aboutBuilding(place.id, id).then((a) => { if (here) setAbout(a); }); return () => { here = false; }; }, [place.id, id]);
  const meters = (n: number) => `${new Intl.NumberFormat(language).format(n)} m`, story = about?.story?.[language] ?? about?.story?.en, told = about?.story?.[language] ? language : "en", site = web(about?.website);
  const rows: Row[] = [...(s.height ? [{ k: "height", v: meters(s.height) }] : []), ...(s.elevation ? [{ k: "elevation", v: meters(s.elevation) }] : [])];
  return (
    <>
      <div className="grid gap-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0"><H>{s.name}</H></div>
          <Share url={`${SITE}/${place.id}?building=${id}`} title={`${s.name}, ${place.name}`} />
        </div>
        <p className="text-muted">{[s.names?.[language], t(`sight.${s.kind}`)].filter(Boolean).join(" · ")}</p>
      </div>
      <Exa found={found} sight />
      {story && (found === "busy" || !(found?.about || found?.surprise || found?.story)) && <Story lang={told} {...story} />}
      {rows.length > 0 && <Known rows={rows} />}
      <p className="flex flex-wrap gap-2">
        {site && <Go href={site}>{t("fact.website")}</Go>}
        <Go href={`https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: `${s.name}, ${place.english ?? place.name}` })}`}>{t("link.google")}</Go>
      </p>
      <Copy fold color="bg-[#f3c56b] text-black hover:brightness-110" label={t("improve.sight")} text={contributePrompt(text, { place, building: { id, name: s.name, at: s.at } })} />
      <p className="-mt-2 text-[15px] text-muted">{t("paste.building")}</p>
      <p className="text-[15px]"><Out href={`https://www.openstreetmap.org/node/${id.slice(1)}`}>OpenStreetMap</Out></p>
    </>
  );
}

/** The story, the key facts, what is inside and where to go next. What isn't known is left out. */
function Building({ picked: { facts: f, edit, id, at }, place }: { picked: Extract<Picked, { type: "building" }>; place: Listed }) {
  const text = useText(), { t, language } = text, [about, setAbout] = useState<About | null>(null), [all, setAll] = useState(false), open = useOpen(), found = useFound(place.id, id, Boolean(about && (f.name || about.address)));
  useEffect(() => { let here = true; void aboutBuilding(place.id, id).then((a) => { if (here) setAbout(a); }); return () => { here = false; }; }, [place.id, id]);
  const a = about ?? {}, given = edit?.facts ?? {}, named = edit?.name ?? f.name, name = named ?? a.address ?? t("unnamed"), says = (list?: Record<string, string>[]) => list?.map((n) => n[language] ?? n.en).join(", ");
  const use = f.use && f.use !== "yes" ? (`use.${f.use}` in WORDS ? t(`use.${f.use}` as Key) : KINDS.includes(f.use) ? t(`shop.kind.${f.use}` as Key) : words(f.use)) : undefined, height = f.height && (!f.floors || f.height >= f.floors * 2) ? Math.round(f.height) : undefined;
  const known: Record<string, string | undefined> = {
    year: !about || a.doubt ? undefined : f.year?.replace(/^(\d{4})-\d\d(-\d\d)?$/, "$1") ?? a.year, architect: says(a.architect) ?? f.architect, style: says(a.style),
    // Someone checked one of the two, so the other keeps a row of its own.
    ...(height && f.floors && !given.height && !given.floors ? { height: t("fact.tall", { height, floors: f.floors }) } : { height: height ? `${height} m` : undefined, floors: f.floors ? String(f.floors) : undefined }),
    heritage: says(a.heritage),
  };
  // Checked facts carry their source.
  const rows = [...new Set([...ORDER, ...Object.keys(given)])].flatMap((k): Row[] => (k in given ? [{ k, v: `${given[k].value}${k === "height" ? " m" : ""}`, from: given[k] }] : known[k] ? [{ k, v: known[k] }] : []));
  const story = a.story?.[language] ?? a.story?.en, told = a.story?.[language] ? language : "en", week = readHours(a.hours), [today, minute] = a.zone ? nowIn(a.zone) : [0, 0], now = week && a.zone ? openNow(week, [today, minute]) : null, inside = a.inside ?? [], address = given.address ? undefined : a.address;
  const highlights = found && found !== "busy" && found.inside.length > 0, list = (shops: NonNullable<About["inside"]>) => (
    <ul className="grid gap-1">
      {shops.map((s, i) => (
        <li key={i} className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 wrap-anywhere">{web(s.website) ? <Out href={s.website!}>{s.name}</Out> : <span className="font-medium">{s.name}</span>}</span>
          <span className="shrink-0 text-right text-[15px] text-muted">{t(KINDS.includes(s.kind) ? (`shop.kind.${s.kind}` as Key) : "shop.kind.other")}</span>
        </li>
      ))}
    </ul>
  );
  const site = web(f.website) ?? a.website, under = [use, named ? address : undefined].filter(Boolean).join(" · ");
  return (
    <>
      <div className="grid gap-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0"><H>{name}</H></div>
          <Share url={`${SITE}/${place.id}?building=${id}`} title={`${name}, ${place.name}`} />
        </div>
        {under && <p className="text-muted first-letter:uppercase">{under}</p>}
        {about && !under && !edit && !story && !rows.length && <p className="text-muted">{t("known.0")}</p>}
      </div>
      <Exa found={found} />
      {/* Wikipedia speaks while Exa is looking, and afterwards only when nothing better was found. */}
      {story && (found === "busy" || !(found?.about || found?.surprise || found?.story)) && (
        <Story lang={told} {...story} />
      )}
      {rows.length > 0 && (
        <Known rows={rows} />
      )}
      {(week || a.entry) && (
        <section className="grid gap-1.5">
          <h3 className="label text-muted">{t("visit")}</h3>
          {a.entry && <p className="font-semibold">{t("fact.entry")}: {t(`entry.${a.entry}`)}</p>}
          {week && now && <details><summary className="cursor-pointer font-semibold">{open(now, today)}</summary><Hours week={week} today={today} className="pt-2" /></details>}
          {week && <p className="text-[15px] text-muted">{t("shop.source.hours")}</p>}
        </section>
      )}
      {/* The full list folds away when the best of what is inside is already shown. */}
      {inside.length > 0 && (highlights ? (
        <details><summary className="cursor-pointer font-semibold">{t("inside.all", { count: inside.length })}</summary><div className="pt-2">{list(inside)}</div></details>
      ) : (
        <section className="grid gap-1.5">
          <h3 className="label text-muted">{t("inside")}</h3>
          {list(all ? inside : inside.slice(0, SOME))}
          {inside.length > SOME && <button onClick={() => setAll(!all)} aria-expanded={all} className="min-h-11 justify-self-start font-medium text-link underline">{all ? t("inside.less") : t("inside.more", { count: inside.length })}</button>}
        </section>
      ))}
      <p className="flex flex-wrap gap-2">
        {site && <Go href={site}>{t("fact.website")}</Go>}
        <Go href={`https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: named ? [named, a.address, place.name].filter(Boolean).join(", ") : at.join(",") })}`}>{t("link.google")}</Go>
        {a.record && <Go href={a.record}>{t("link.record")}</Go>}
      </p>
      <Copy fold color="bg-[#f3c56b] text-black hover:brightness-110" label={t("improve")} text={contributePrompt(text, { place, building: { id, name: named, at } })} />
      <p className="-mt-2 text-[15px] text-muted">{t("paste.building")}</p>
      {edit?.notes && <p>{edit.notes}</p>}
      <p className="flex flex-wrap gap-x-5 gap-y-1 text-[15px]">
        <Out href={`https://www.openstreetmap.org/${id[0] === "w" ? "way" : "relation"}/${id.slice(1)}`}>OpenStreetMap</Out>
        {edit?.shapeSources?.map((u) => <Out key={u} href={u}>{t("fact.shape", { site: new URL(u).hostname.replace("www.", "") })}</Out>)}
      </p>
    </>
  );
}

const Go = ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center rounded-lg border border-line px-4 font-medium hover:bg-surface">{children}</a>;
const Out = ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} target="_blank" rel="noopener noreferrer" className="font-medium text-link underline">{children}</a>;
const Rows = ({ rows }: { rows: [string, string | undefined][] }) => {
  const known = rows.filter(([, v]) => v);
  return known.length ? <dl className="grid grid-cols-2 gap-2">{known.map(([k, v]) => <div key={k} className="rounded-lg bg-surface px-4 py-2.5"><dt className="text-muted">{k}</dt><dd className="text-lg leading-snug font-semibold first-letter:uppercase">{v}</dd></div>)}</dl> : null;
};
