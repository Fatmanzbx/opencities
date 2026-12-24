"use client";
import type { Did } from "@/lib/contributors";
import { T, useText } from "./text";

/** What someone did for a place, such as "Boston: Added the city and improved 7 buildings". */
export function DidFor({ place: { id, name, kind, did } }: { place: { id: string; name: string; kind: "city" | "park"; did: Did } }) {
  const { t, count, language } = useText();
  const things = new Intl.ListFormat(language).format((["buildings", "bridges", "businesses"] as const).flatMap((k) => (did[k] ? [count(k, did[k])] : [])));
  const says = did.added ? (things ? t(`people.both.${kind}`, { things }) : t(`people.added.${kind}`)) : t("people.improved", { things });
  return <T k="people.did" values={{ place: name, did: says }} links={{ a: `/${id}` }} />;
}
export function ShareName({ place }: { place?: string }) { const { t } = useText(); return place ? t("people.share.place", { place }) : t("people.share"); }
