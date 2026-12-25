/** Reads the common ways OpenStreetMap writes opening hours. Anything else gives null, so nothing is claimed that isn't certain. By zhou-boxuan. */
export type Span = [open: number, close: number];
/** Minutes after midnight for each day, Monday first. Closing after midnight goes past 1440. */
export type Week = Span[][];
/** Whether it is open now, and when that changes: the minute of the day, and how many days ahead. No minute means it is always open. */
export type State = { open: boolean; at?: number; days?: number };

const DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"], DAY = 1440;
const D = "(?:Mo|Tu|We|Th|Fr|Sa|Su)", LIST = `${D}(?:\\s*-\\s*${D})?(?:\\s*,\\s*${D}(?:\\s*-\\s*${D})?)*`, T = "\\d{1,2}:\\d{2}", TIMES = `${T}\\s*-\\s*${T}(?:\\s*,\\s*${T}\\s*-\\s*${T})*`;
const RULE = new RegExp(`^(${LIST})?\\s*:?\\s*(${TIMES}|off|closed|24/7)$`, "i");

const minutes = (t: string) => { const [h, m] = t.split(":").map(Number); return h <= 28 && m < 60 ? h * 60 + m : NaN; };
export function readHours(text?: string): Week | null {
  if (!text) return null;
  const week: Week = DAYS.map(() => []);
  // A comma can also start a new rule, as in "Mo-Fr 08:00-17:00, Sa 09:00-12:00".
  for (const raw of text.replace(/[–—]/g, "-").replace(new RegExp(`(${T})\\s*,\\s*(?=${D})`, "g"), "$1;").split(";")) {
    const rule = raw.trim();
    // Holidays are left out, because this can't know which days they are.
    if (!rule || /^(PH|SH)(,\s*(PH|SH))?\s+\S+$/i.test(rule)) continue;
    const m = rule.replace(/\s*,?\s*PH\b\s*,?/, (s) => (/,/.test(s) ? " " : s)).replace(/\s+/g, " ").match(RULE);
    if (!m) return null;
    const on = new Set<number>();
    if (!m[1]) DAYS.forEach((_, i) => on.add(i));
    else for (const part of m[1].split(",")) {
      const [a, b = a] = part.split("-").map((d) => DAYS.findIndex((x) => x.toLowerCase() === d.trim().toLowerCase()));
      for (let i = a; ; i = (i + 1) % 7) { on.add(i); if (i === b) break; }
    }
    const spans: Span[] = [];
    if (m[2] === "24/7") spans.push([0, DAY]);
    else if (!/^(off|closed)$/i.test(m[2])) for (const s of m[2].split(",")) {
      const [open, shut] = s.split("-").map((t) => minutes(t.trim()));
      if (Number.isNaN(open) || Number.isNaN(shut)) return null;
      spans.push([open, shut <= open ? shut + DAY : shut]);
    }
    // A later rule replaces an earlier one for the same day.
    for (const d of on) week[d] = spans;
  }
  return week.some((d) => d.length) ? week : null;
}

/** The day, Monday first, and the minute there now. */
export function nowIn(zone: string, date = new Date()): [day: number, minute: number] {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date).map((x) => [x.type, x.value]));
  return [DAYS.findIndex((d) => p.weekday.startsWith(d)), Number(p.hour) * 60 + Number(p.minute)];
}
export function openNow(week: Week, [day, minute]: [number, number]): State {
  if (week.every((d) => d.some(([a, b]) => a === 0 && b >= DAY))) return { open: true };
  // Late hours belong to the day before.
  for (const back of [0, 1]) for (const [a, b] of week[(day - back + 7) % 7]) {
    const t = minute + back * DAY;
    if (t < a || t >= b) continue;
    // Hours that run straight into the next day's.
    const next = b === DAY ? week[(day - back + 8) % 7].find(([x]) => x === 0) : undefined;
    return { open: true, at: (next ? next[1] : b) % DAY };
  }
  for (let days = 0; days <= 7; days++) for (const [a] of [...week[(day + days) % 7]].sort((x, y) => x[0] - y[0])) if (days || a > minute) return { open: false, at: a % DAY, days };
  return { open: false };
}
