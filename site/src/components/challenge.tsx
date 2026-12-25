"use client";
import { useEffect, useState } from "react";
import { useText } from "./text";
import type { Listed } from "@/lib/brand";
import { CHALLENGE, dayOf, progress } from "@/lib/challenge";
import { localeOf } from "@/lib/language";

/** The monthly challenge, as one quiet line on the Contribute page. It never covers the map. */
export function Challenge({ places }: { places: Listed[] }) {
  // The day is only known in the browser, so nothing shows until then.
  const { t, language } = useText(), [today, setToday] = useState("");
  useEffect(() => setToday(dayOf(new Date())), []);
  const now = today ? progress(places, today) : null;
  if (!now) return null;
  const [y, m, d] = CHALLENGE.end.split("-").map(Number), date = new Date(y, m - 1, d).toLocaleDateString(localeOf(language), { month: "long", day: "numeric" });
  return <p className="text-muted">{now.done ? `${t("challenge.met")} ${t("challenge.built", { built: now.built })}` : `${t("challenge.goal", { goal: now.goal, date })} ${t("challenge.now", { built: now.built, left: now.left })}`}</p>;
}
