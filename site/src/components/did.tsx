"use client";
import { type Listed, placeIn } from "@/lib/brand";
import type { Did } from "@/lib/contributors";
import { localeOf, pathOf } from "@/lib/language";
import { T, useText } from "./text";

/** What someone did for a place, such as "Boston: Added the city and improved 7 buildings". */
export function DidFor({ place, did }: { place: Listed; did: Did }) {
  const { t, count, language } = useText(), { id, name, kind } = placeIn(place, language);
  const things = new Intl.ListFormat(localeOf(language)).format((["buildings", "bridges", "businesses"] as const).flatMap((k) => (did[k] ? [count(k, did[k])] : [])));
  const says = did.added ? (things ? t(`people.both.${kind}`, { things }) : t(`people.added.${kind}`)) : t("people.improved", { things });
  return <T k="people.did" values={{ place: name, did: says }} links={{ a: pathOf(id) }} />;
}
export function ShareName({ place }: { place?: Listed | null }) { const { t, language } = useText(); return place ? t("people.share.place", { place: placeIn(place, language).name }) : t("people.share"); }
export function SeePlace({ place }: { place: Listed }) { const { t, language } = useText(); return t("see3d", { place: placeIn(place, language).name }); }
