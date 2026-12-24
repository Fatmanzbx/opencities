"use client";
import { useState } from "react";

/** Text to copy, with one big button above it. */
export function Copy({ text, label, small }: { text: string; label: string; small?: boolean }) {
  const [state, setState] = useState<"" | "done" | "failed">("");
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setState("done"); } catch { setState("failed"); }
    setTimeout(() => setState(""), 2500);
  };
  return (
    <div className="grid gap-2.5">
      <button onClick={copy} className={`min-h-12 rounded-xl bg-hat px-5 font-extrabold text-navy hover:brightness-95 ${small ? "justify-self-start" : "text-xl"}`}>
        <span aria-live="polite">{state === "done" ? "Copied" : state === "failed" ? "Select the text below to copy" : label}</span>
      </button>
      <pre tabIndex={0} className={`overflow-auto rounded-xl bg-code p-4 font-mono text-sm leading-relaxed font-normal whitespace-pre-wrap text-code-ink ${small ? "" : "max-h-56"}`}>{text}</pre>
    </div>
  );
}
