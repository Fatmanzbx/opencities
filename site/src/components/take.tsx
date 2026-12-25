"use client";
import Link from "next/link";
import { addressIn } from "@/lib/language";
import { useText } from "./text";

/** Starts a place's tour, in the visitor's own language. */
export function TakeTour({ place }: { place: string }) {
  const { t, language } = useText();
  return <Link href={addressIn(language, `/${place}`)} className="flex min-h-14 items-center justify-center gap-2.5 rounded-lg bg-[#f3c56b] px-6 py-2 text-center text-xl font-semibold text-black hover:brightness-105 max-sm:col-span-2">{t("tour.take")}<span aria-hidden>→</span></Link>;
}
