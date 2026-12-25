import type { State, Week } from "opencities/hours";
import { localeOf } from "@/lib/language";
import { useText } from "./text";

// January 1, 2024 was a Monday.
const dayIn = (language: string, d: number) => new Intl.DateTimeFormat(localeOf(language), { weekday: "long", timeZone: "UTC" }).format(Date.UTC(2024, 0, 1 + d));
const timeIn = (language: string, m: number) => new Intl.DateTimeFormat(localeOf(language), { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(Date.UTC(2024, 0, 1, 0, m % 1440));

/** Whether somewhere is open now, in one short sentence. */
export function useOpen() {
  const { t, language } = useText();
  return (now: State, today: number) => (now.at === undefined ? t(now.open ? "shop.always" : "shop.off") : now.open ? t("shop.open", { time: timeIn(language, now.at) }) : now.days ? t("shop.closed.day", { day: dayIn(language, (today + now.days) % 7), time: timeIn(language, now.at) }) : t("shop.closed", { time: timeIn(language, now.at) }));
}
export function Hours({ week, today, className = "" }: { week: Week; today: number; className?: string }) {
  const { t, language } = useText();
  return <dl className={`grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 ${className}`}>{week.map((spans, i) => <div key={i} className={`contents ${i === today ? "font-semibold" : ""}`}><dt>{dayIn(language, i)}</dt><dd>{spans.length ? spans.map(([a, b]) => (a === 0 && b >= 1440 ? t("shop.always") : `${timeIn(language, a)} – ${timeIn(language, b)}`)).join(", ") : t("shop.off")}</dd></div>)}</dl>;
}
