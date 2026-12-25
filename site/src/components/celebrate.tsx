"use client";
import { useEffect, useRef } from "react";
import { type Listed, SITE } from "@/lib/brand";
import { track } from "@/lib/analytics";
import { badgeOf } from "@/lib/tour";
import { Confetti } from "./confetti";
import { ShareCertificate } from "./share";
import { PassportLink } from "./take";
import { useText } from "./text";

/** All five visited: the badge, with ways to share it. `party` throws the paper, and is off when someone only comes back to it. */
export function Celebrate({ place, party, onClose, onExplore }: { place: Listed; party: boolean; onClose: () => void; onExplore: () => void }) {
  const { t, language } = useText(), close = useRef<HTMLButtonElement>(null), box = useRef<HTMLDivElement>(null), done = useRef(onClose), { page, image } = badgeOf(language, place.id);
  done.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    close.current?.focus({ preventScroll: true });
    // While someone roams, their keys would still move them, and Escape would leave the walk.
    const key = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      if (e.key === "Escape") return done.current();
      if (e.key !== "Tab") return;
      const all = [...box.current!.querySelectorAll<HTMLElement>("a[href], button")], i = all.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey ? i <= 0 : i === all.length - 1) { e.preventDefault(); all[e.shiftKey ? all.length - 1 : 0].focus(); }
    };
    addEventListener("keydown", key, true);
    return () => { removeEventListener("keydown", key, true); before?.focus?.({ preventScroll: true }); };
  }, []);
  return (
    <div className="fixed inset-0 z-60 grid place-items-center overflow-y-auto bg-black/60 p-4" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="tour-done" className="grid w-full max-w-2xl gap-4 rounded-xl bg-page p-5 text-ink shadow-2xl max-sm:p-4">
        <div className="flex items-start justify-between gap-3">
          <div><h2 id="tour-done" className="text-[2.2rem] leading-none max-sm:text-[1.7rem]">{t("tour.done")}</h2><p className="pt-2 text-muted">{t("tour.done.text")}</p></div>
          <button ref={close} onClick={onClose} aria-label={t("walk.close")} className="-mt-2 -me-2 grid size-11 shrink-0 place-items-center"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg></button>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image} alt={t("tour.toured", { place: place.name })} width={1200} height={630} className="h-auto w-full rounded-lg bg-[#faf7f0] shadow-[0_1px_2px_rgb(0_0_0/.12),0_18px_50px_-12px_rgb(0_0_0/.35)]" />
        <ShareCertificate page={`${SITE}${page}`} image={image} title={t("tour.toured", { place: place.name })} text={t("tour.told", { place: place.name })} onShare={() => track("badge shared", { place: place.id })}>
          <PassportLink />
          <button onClick={onExplore} className="flex min-h-14 items-center justify-center rounded-lg bg-[#f3c56b] px-5 font-semibold text-black hover:brightness-105 max-sm:col-span-2">{t("explore")}</button>
        </ShareCertificate>
      </div>
      {party && <Confetti burst={{ n: 0, x: 0, y: 0, big: true }} />}
    </div>
  );
}
