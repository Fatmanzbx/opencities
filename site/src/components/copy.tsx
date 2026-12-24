"use client";
import { useState } from "react";

/** A big button that copies the text. The text itself shows below when `open`, or when the browser won't copy. */
export function Copy({ text, label, small, open }: { text: string; label: string; small?: boolean; open?: boolean }) {
  const [state, setState] = useState<"" | "done" | "failed">("");
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setState("done"); setTimeout(() => setState(""), 2500); } catch { setState("failed"); }
  };
  return (
    <div className="grid gap-4">
      <button onClick={copy} className={`rounded-lg px-5 ${small ? "min-h-12 border border-line font-medium hover:border-ink" : "min-h-20 max-sm:min-h-16 bg-ink text-2xl font-semibold tracking-tight text-page hover:opacity-85"}`}>
        <span aria-live="polite">{state === "done" ? "Copied" : state === "failed" ? "Select the text below" : label}</span>
      </button>
      {(open || state === "failed") && <pre tabIndex={0} className="rounded-lg border border-line bg-surface p-5 font-sans text-[17px] leading-relaxed break-words whitespace-pre-wrap">{text}</pre>}
    </div>
  );
}
