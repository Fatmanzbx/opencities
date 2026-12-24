import { useState } from "react";
import type { Found } from "@/lib/more";
import { useText } from "./text";

/* eslint-disable @next/next/no-img-element */
const Logo = () => <picture className="mx-1.5 inline-block"><source srcSet="/brand/exa-white.svg" media="(prefers-color-scheme: dark)" /><img src="/brand/exa-blue.svg" alt="Exa" className="h-5 w-auto" /></picture>;

/** Looks up one building on the web, only when someone asks for it. */
export function More({ place, building }: { place: string; building: string }) {
  const { t, language } = useText(), [state, setState] = useState<"" | "busy" | "failed">(""), [got, setGot] = useState<{ language: string; facts: Found[] } | null>(null);
  const ask = async () => {
    setState("busy");
    try {
      const r = await fetch(`/api/more?${new URLSearchParams({ place, building, language })}`);
      if (!r.ok) throw new Error(`${r.status}`);
      setGot({ language, facts: (await r.json()).facts }); setState("");
    } catch { setState("failed"); }
  };
  const [before, after] = t("more", { exa: "\n" }).split("\n");
  return (
    <section aria-live="polite" className="grid gap-2">
      {!got && <button onClick={ask} disabled={state === "busy"} className="flex min-h-12 items-center justify-center rounded-lg border border-line px-4 text-lg font-semibold hover:bg-surface disabled:opacity-60">{state === "busy" ? t("more.busy") : <span className="flex items-center whitespace-pre">{before}<Logo />{after}</span>}</button>}
      {state === "failed" && <p>{t("more.failed")}</p>}
      {got && !got.facts.length && <p>{t("more.none")}</p>}
      {got && got.facts.length > 0 && (
        <>
          <h3 className="label text-muted">{t("more.title")}</h3>
          <ul lang={got.language} className="grid gap-3">
            {got.facts.map((f) => <li key={f.text} className="leading-snug">{f.text}{" "}<a href={f.url} target="_blank" rel="noopener noreferrer" className="text-[15px] font-medium wrap-anywhere text-link underline">{new URL(f.url).hostname.replace(/^www\./, "")}</a></li>)}
          </ul>
          <p className="flex flex-wrap items-center text-[15px] text-muted">{t("more.note")}<a href="https://exa.ai" target="_blank" rel="noopener noreferrer"><Logo /></a></p>
        </>
      )}
    </section>
  );
}
