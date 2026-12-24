import { useState } from "react";
import type { Found } from "@/lib/more";
import { useText } from "./text";

/* eslint-disable @next/next/no-img-element */
const WHITE = <img src="/brand/exa-white.svg" alt="Exa" className="mx-1.5 h-5 w-auto" />;
const Logo = () => <picture className="mx-1.5 inline-block"><source srcSet="/brand/exa-white.svg" media="(prefers-color-scheme: dark)" /><img src="/brand/exa-blue.svg" alt="Exa" className="h-5 w-auto" /></picture>;
const From = ({ url, className = "text-link" }: { url: string; className?: string }) => <a href={url} target="_blank" rel="noopener noreferrer" className={`text-[15px] font-medium wrap-anywhere underline ${className}`}>{new URL(url).hostname.replace(/^www\./, "")}</a>;
/** Exa's own blue. */
const BLUE = "bg-[#1018eb] text-white";

/** Looks up one building on the web, only when someone asks for it: a surprise first, then a story, then what to look for inside. */
export function More({ place, building }: { place: string; building: string }) {
  const { t, language } = useText(), [state, setState] = useState<"" | "busy" | "failed">(""), [got, setGot] = useState<(Found & { language: string }) | null>(null);
  const ask = async () => {
    setState("busy");
    try {
      const r = await fetch(`/api/more?${new URLSearchParams({ place, building, language })}`, { cache: "no-cache" });
      if (!r.ok) throw new Error(`${r.status}`);
      setGot({ ...(await r.json()), language }); setState("");
    } catch { setState("failed"); }
  };
  const [before, after] = t("more", { exa: "\n" }).split("\n");
  return (
    <section aria-live="polite" className="grid gap-4">
      {!got && <button onClick={ask} disabled={state === "busy"} className={`flex min-h-14 items-center justify-center rounded-lg px-4 text-lg font-semibold hover:opacity-90 ${BLUE}`}>{state === "busy" ? <span className="animate-pulse motion-reduce:animate-none">{t("more.busy")}</span> : <span className="flex items-center whitespace-pre">{before}{WHITE}{after}</span>}</button>}
      {state === "failed" && <p>{t("more.failed")}</p>}
      {got && (got.surprise || got.story || got.inside.length > 0 ? (
        <>
          {got.surprise && (
            <div className={`grid gap-2.5 rounded-lg p-5 ${BLUE}`}>
              <h3 className="label">{t("more.surprise")}</h3>
              <p lang={got.language} className="serif text-[1.65rem] leading-[1.18]">{got.surprise.text}</p>
              <From url={got.surprise.url} className="text-white" />
            </div>
          )}
          {got.story && (
            <div lang={got.language} className="grid gap-1.5">
              <h3 className="serif text-2xl leading-tight">{got.story.title}</h3>
              <p className="text-lg leading-snug">{got.story.text}</p>
              <From url={got.story.url} />
            </div>
          )}
          {got.inside.length > 0 && (
            <div className="grid gap-2">
              <h3 className="serif text-2xl leading-tight">{t("more.inside")}</h3>
              <ul lang={got.language} className="grid gap-2">
                {got.inside.map((x) => <li key={x.name} className="rounded-lg bg-surface p-3.5 leading-snug"><p className="text-lg font-semibold">{x.name}</p><p>{x.text}</p><From url={x.url} /></li>)}
              </ul>
            </div>
          )}
          <p className="text-[15px] text-muted">{t("more.note")}<a href="https://exa.ai" target="_blank" rel="noopener noreferrer" className="inline-block align-middle"><Logo /></a></p>
        </>
      ) : <p>{t("more.none")}</p>)}
    </section>
  );
}
