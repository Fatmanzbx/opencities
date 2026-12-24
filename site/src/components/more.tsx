import { useEffect, useState } from "react";
import type { Found } from "@/lib/more";
import { useText } from "./text";

/** Someone clicking from building to building isn't reading yet, so a search starts only once they stop. */
const PAUSE = 700;
/** Looks up the open building on the web. It gives nothing if that fails, and the panel shows what it already knows. */
export function useFound(place: string, building: string, ready: boolean): Found | "busy" | null {
  const { language } = useText(), [got, setGot] = useState<{ language: string; found: Found | null } | null>(null);
  useEffect(() => {
    if (!ready) return;
    const stop = new AbortController(), wait = setTimeout(async () => {
      let found: Found | null = null;
      try { const r = await fetch(`/api/more?${new URLSearchParams({ place, building, language })}`, { cache: "no-cache", signal: stop.signal }); if (r.ok) found = await r.json(); } catch { /* the panel goes on without it */ }
      if (!stop.signal.aborted) setGot({ language, found });
    }, PAUSE);
    return () => { clearTimeout(wait); stop.abort(); };
  }, [place, building, language, ready]);
  return !ready ? null : got?.language === language ? got.found : "busy";
}

/* eslint-disable @next/next/no-img-element */
const Logo = () => <picture className="mx-1 inline-block align-middle"><source srcSet="/brand/exa-white.svg" media="(prefers-color-scheme: dark)" /><img src="/brand/exa-blue.svg" alt="Exa" className="h-5 w-auto" /></picture>;
const From = ({ url, className = "text-link" }: { url: string; className?: string }) => <a href={url} target="_blank" rel="noopener noreferrer" className={`text-[15px] font-medium wrap-anywhere underline ${className}`}>{new URL(url).hostname.replace(/^www\./, "")}</a>;
/** Exa's own blue. */
const BLUE = "rounded-lg bg-[#1018eb] p-5 text-white";

/** A surprise first, then what the building is, a story, and what to look for inside. */
export function Exa({ found, sight }: { found: Found | "busy" | null; /** A mountain or a waterfall, not a building. */ sight?: boolean }) {
  const { t, language } = useText();
  if (found === "busy") return <div role="note" className={`flex min-h-40 items-center justify-center ${BLUE}`}><span className="animate-pulse text-lg font-semibold motion-reduce:animate-none">{t(sight ? "more.busy.sight" : "more.busy")}</span></div>;
  if (!found || !(found.about || found.surprise || found.story || found.inside.length)) return null;
  const { about, surprise, story, inside } = found, [before, after] = t(sight ? "more.powered.sight" : "more.powered", { exa: "\n" }).split("\n");
  return (
    <section className="grid gap-4">
      {surprise && (
        <div className={`grid gap-2.5 ${BLUE}`}>
          <h3 className="label">{t("more.surprise")}</h3>
          <p lang={language} className="serif text-[1.65rem] leading-[1.18]">{surprise.text}</p>
          <From url={surprise.url} className="text-white" />
        </div>
      )}
      {about && <p lang={language} className="text-lg leading-snug">{about.text}{" "}<From url={about.url} /></p>}
      {story && (
        <div lang={language} className="grid gap-1.5">
          <h3 className="serif text-2xl leading-tight">{story.title}</h3>
          <p className="leading-snug">{story.text}{" "}<From url={story.url} /></p>
        </div>
      )}
      {inside.length > 0 && (
        <div className="grid gap-2">
          <h3 className="serif text-2xl leading-tight">{t(sight ? "more.here" : "more.inside")}</h3>
          <ul lang={language} className="grid gap-2">
            {inside.map((x) => <li key={x.name} className="rounded-lg bg-surface p-3.5 leading-snug"><p className="text-lg font-semibold">{x.name}</p><p>{x.text}{" "}<From url={x.url} /></p></li>)}
          </ul>
        </div>
      )}
      <div className="text-[15px] text-muted"><p>{before}<a href="https://exa.ai" target="_blank" rel="noopener noreferrer"><Logo /></a>{after}</p><p>{t("more.note")}</p></div>
    </section>
  );
}
