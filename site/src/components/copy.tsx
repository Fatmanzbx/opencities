"use client";
import { useState } from "react";

/** One big button that copies the text, which stays folded away unless it is short. */
export function Copy({ text, label, small, open }: { text: string; label: string; small?: boolean; open?: boolean }) {
  const [state, setState] = useState<"" | "done" | "failed">(""), [seen, setSeen] = useState(Boolean(open));
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setState("done"); } catch { setState("failed"); setSeen(true); }
    setTimeout(() => setState(""), 2500);
  };
  return (
    <div className="grid gap-1.5">
      <button onClick={copy} className={`min-h-12 rounded-lg px-5 font-medium ${small ? "border border-line hover:border-ink" : "bg-ink text-page hover:opacity-85"}`}>
        <span aria-live="polite">{state === "done" ? "Copied" : state === "failed" ? "Select the text below to copy" : label}</span>
      </button>
      {!small && !open && <button onClick={() => setSeen(!seen)} aria-expanded={seen} className="min-h-10 justify-self-start font-medium text-link underline">{seen ? "Hide the prompt" : "Read the prompt"}</button>}
      {seen && <pre tabIndex={0} className="max-h-72 overflow-y-auto rounded-lg bg-code p-4 font-mono text-sm leading-relaxed font-normal break-words whitespace-pre-wrap text-code-ink [scrollbar-width:thin]">{text}</pre>}
    </div>
  );
}
