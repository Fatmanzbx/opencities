"use client";
import { useState } from "react";
import { useText } from "./text";

/** A big button that copies a prompt. The prompt shows below it, or folds away behind a link with `fold`. */
export function Copy({ text, label, fold, color = "bg-ink text-page hover:opacity-85" }: { text: string; label: string; fold?: boolean; color?: string }) {
  const { t } = useText(), [state, setState] = useState<"" | "done" | "failed">(""), [seen, setSeen] = useState(!fold);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setState("done"); setTimeout(() => setState(""), 2500); } catch { setState("failed"); setSeen(true); }
  };
  return (
    <div className="grid gap-3">
      <button onClick={copy} className={`min-h-20 rounded-lg px-5 text-2xl font-semibold tracking-tight max-sm:min-h-16 ${color}`}>
        <span aria-live="polite">{state === "done" ? t("copy.done") : state === "failed" ? t("copy.failed") : label}</span>
      </button>
      {fold && (
        <button onClick={() => setSeen(!seen)} aria-expanded={seen} className="flex min-h-11 items-center gap-2 justify-self-start font-medium">
          <svg className={`transition-transform motion-reduce:transition-none ${seen ? "rotate-90" : ""}`} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5l7 7-7 7" /></svg>
          {seen ? t("copy.hide") : t("copy.see")}
        </button>
      )}
      {/* Dark and monospaced in both themes, so the prompt never reads as part of the page. */}
      {seen && (
        <div className="overflow-hidden rounded-lg border border-[#333] bg-[#0f1113] text-[#ededed]">
          <p className="label border-b border-[#333] px-4 py-2.5">{t("copy.title")}</p>
          <pre tabIndex={0} className="p-4 font-mono text-[15px] leading-[1.65] break-words whitespace-pre-wrap">{text}</pre>
        </div>
      )}
    </div>
  );
}

/** Opens the phone's share menu, or copies the link on a computer. */
export function Share({ url, title }: { url: string; title: string }) {
  const { t } = useText(), [said, setSaid] = useState("");
  const say = (s: string) => { setSaid(s); setTimeout(() => setSaid(""), 2500); };
  const share = async () => {
    if (matchMedia("(pointer: coarse)").matches && navigator.share) { try { await navigator.share({ title, url }); return; } catch (e) { if ((e as Error).name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(url); say(t("share.copied")); } catch { say(t("share.failed")); }
  };
  return (
    <button onClick={share} aria-label={said || t("share.name", { name: title })} title={t("share.building")} className="flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-line px-3.5 font-medium hover:border-ink">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={said === t("share.copied") ? "M5 12.5l4.5 4.5L19 7.5" : "M12 15V3.5M7.5 8 12 3.5 16.5 8M5 12.5V20h14v-7.5"} /></svg>
      <span aria-live="polite">{said || t("share")}</span>
    </button>
  );
}
