"use client";
import { useEffect, useState } from "react";

const button = "flex min-h-12 items-center justify-center rounded-lg border border-line px-5 font-semibold hover:border-ink";

/** Shares a certificate. Phones send the picture and the link together. Elsewhere the link itself shows the picture. */
export function ShareCertificate({ page, image, title, text }: { page: string; image: string; title: string; text: string }) {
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
    // Many apps drop a separate link when a picture comes along, so the link goes in the words.
    const both = picture && { files: [picture], text: `${text} ${page}` };
    try { await navigator.share(both && navigator.canShare?.(both) ? both : { title, text, url: page }); } catch (e) { if ((e as Error).name !== "AbortError") copy(); }
  };
  const copy = async () => { try { await navigator.clipboard.writeText(page); say("Link copied"); } catch { say("Copy it from the address bar"); } };
  const post = (site: string, query: Record<string, string>) => `${site}?${new URLSearchParams(query)}`;
  const sites: [string, string][] = [["LinkedIn", post("https://www.linkedin.com/sharing/share-offsite/", { url: page })], ["X", post("https://x.com/intent/post", { text, url: page })], ["Facebook", post("https://www.facebook.com/sharer/sharer.php", { u: page })]];
  return (
    <div className="flex flex-wrap gap-2.5 max-sm:grid max-sm:w-full max-sm:grid-cols-2">
      {menu && <button onClick={share} className="min-h-12 rounded-lg bg-[#0b5cad] px-6 font-semibold text-white hover:brightness-110 max-sm:col-span-2">Share</button>}
      {sites.map(([to, href], i) => <a key={to} href={href} target="_blank" rel="noopener noreferrer" aria-label={`Share on ${to}`} className={i || menu ? button : "flex min-h-12 items-center justify-center rounded-lg bg-[#0b5cad] px-5 font-semibold text-white hover:brightness-110 max-sm:col-span-2"}>{i || menu ? to : `Share on ${to}`}</a>)}
      <a href={image} download={name} className={button}>Save image</a>
      <button onClick={copy} className={`${button} ${menu ? "max-sm:col-span-2" : ""}`}><span aria-live="polite">{said || "Copy link"}</span></button>
    </div>
  );
}
