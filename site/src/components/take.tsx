"use client";
import Link from "next/link";
import { addressIn, pathOf } from "@/lib/language";
import { useText } from "./text";

/** Starts a place's tour, in the visitor's own language. */
export function TakeTour({ place }: { place: string }) {
  const { t, language } = useText();
  return <Link href={addressIn(language, `${pathOf(place)}?tour=1`)} className="flex min-h-14 items-center justify-center gap-2.5 rounded-lg bg-[#f3c56b] px-6 py-2 text-center text-xl font-semibold text-black hover:brightness-105 max-sm:col-span-2">{t("tour.take")}<span aria-hidden className="rtl:-scale-x-100">→</span></Link>;
}

/** The way to every badge a visitor has. */
export function PassportLink() {
  const { t, language } = useText();
  return <Link href={addressIn(language, "/passport")} className="flex min-h-14 items-center justify-center rounded-lg bg-[#0b5cad] px-5 font-semibold text-white hover:brightness-110 max-sm:col-span-2">{t("passport.see")}</Link>;
}
