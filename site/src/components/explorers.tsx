"use client";
import { useEffect, useState } from "react";
import { roundedDown } from "@/lib/explorers";
import { useText } from "./text";

let known: number | null = null;
/** How many people have explored OpenCities. Nothing shows until the number is there, or if it can't be reached. */
export function Explorers() {
  const { t, language } = useText(), [people, setPeople] = useState(known);
  useEffect(() => {
    if (known !== null) return;
    let here = true;
    fetch("/api/explorers").then((r) => (r.ok ? r.json() : null)).then((a) => { known = roundedDown(a?.total); if (here) setPeople(known); }).catch(() => {});
    return () => { here = false; };
  }, []);
  return people === null ? null : <p className="text-[15px] text-muted">{t("home.explorers", { count: new Intl.NumberFormat(language).format(people) })}</p>;
}
