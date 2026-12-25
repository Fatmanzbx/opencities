"use client";
import { useEffect, useState, type ReactNode } from "react";
import { useText } from "./text";

const shape = "flex min-h-14 items-center justify-center gap-2.5 rounded-lg px-5 font-semibold", button = `${shape} border border-line hover:border-ink`;
const LINKEDIN = "M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13Zm1.78 13.02H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0Z";
const X = "M18.24 2.25h3.31l-7.23 8.26 8.5 11.24h-6.66l-5.21-6.82-5.97 6.82H1.68l7.73-8.84L1.25 2.25h6.83l4.71 6.23 5.45-6.23Zm-1.16 17.52h1.83L7.08 4.13H5.12l11.96 15.64Z";

/** Shares a certificate. Phones send the picture and the link together. Elsewhere the link itself shows the picture. */
export function ShareCertificate({ page, image, title, text, onShare, children }: { page: string; image: string; title: string; text: string; /** Someone pressed one of the ways to share. */ onShare?: () => void; /** What comes first in the row. */ children: ReactNode }) {
  const { t } = useText();
  const name = `opencities-${title.normalize("NFD").replace(/[^a-z\d]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase().slice(0, 60) || "certificate"}.jpg`;
  const [picture, setPicture] = useState<File | null>(null), [menu, setMenu] = useState(false), [said, setSaid] = useState("");
  // Fetched early, because a browser only opens its share menu right after a tap.
  useEffect(() => {
    if (!navigator.share || !matchMedia("(pointer: coarse)").matches) return;
    setMenu(true);
    let on = true;
    fetch(image).then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => on && setPicture(new File([b], name, { type: "image/jpeg" }))).catch(() => {});
    return () => { on = false; };
  }, [image, name]);
  const say = (s: string) => { setSaid(s); setTimeout(() => setSaid(""), 2500); };
  const share = async () => {
    onShare?.();
    // Many apps drop a separate link when a picture comes along, so the link goes in the words.
    const both = picture && { files: [picture], text: `${text} ${page}` };
    try { await navigator.share(both && navigator.canShare?.(both) ? both : { title, text, url: page }); } catch (e) { if ((e as Error).name !== "AbortError") copy(); }
  };
  const copy = async () => { try { await navigator.clipboard.writeText(page); say(t("share.copied")); } catch { say(t("share.failed")); } };
  const post = (site: string, query: Record<string, string>) => `${site}?${new URLSearchParams(query)}`;
  const sites = [
    { name: "LinkedIn", says: t("share.linkedin"), logo: LINKEDIN, color: "bg-[#0a66c2] hover:brightness-110", href: post("https://www.linkedin.com/sharing/share-offsite/", { url: page }) },
    { name: t("share.x"), says: t("share.x"), logo: X, color: "border border-black bg-black hover:bg-[#262626] dark:border-[#555]", href: post("https://x.com/intent/post", { text, url: page }) },
  ];
  return (
    <div className="flex flex-wrap gap-2.5 max-sm:grid max-sm:w-full max-sm:grid-cols-2">
      {children}
      {menu && <button onClick={() => void share()} className={`${shape} bg-[#1d6b4c] text-white hover:brightness-110 max-sm:col-span-2`}>{t("share")}</button>}
      {sites.map((x) => <a key={x.name} href={x.href} onClick={onShare} target="_blank" rel="noopener noreferrer" aria-label={x.says} className={`${shape} text-white ${x.color}`}><svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="currentColor" aria-hidden><path d={x.logo} /></svg>{x.name}</a>)}
      <a href={image} download={name} onClick={onShare} className={button}>{t("share.save")}</a>
      <button onClick={() => { onShare?.(); void copy(); }} className={button}><span aria-live="polite">{said || t("share.copy")}</span></button>
    </div>
  );
}
