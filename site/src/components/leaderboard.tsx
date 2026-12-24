"use client";
import Image from "next/image";
import { type Listed, placeIn } from "@/lib/brand";
import type { Leader } from "@/lib/leaders";
import { T, useText } from "./text";

/** Who has added the most places. */
export function Leaderboard({ leaders }: { leaders: Leader<Listed>[] }) {
  const { count, language } = useText();
  if (!leaders.length) return null;
  return (
    <section aria-labelledby="leaderboard" className="grid gap-3 pb-6">
      <h2 id="leaderboard" className="text-3xl"><T k="leaders" /></h2>
      <ol className="grid gap-2">
        {leaders.map(({ user, rank, places }) => (
          <li key={user}>
            <a href={`#${user}`} className="flex items-center gap-3 rounded-lg bg-surface px-3 py-3 hover:brightness-95 sm:gap-4 sm:px-4">
              <span className={`grid size-9 shrink-0 place-items-center rounded-full font-semibold tabular-nums ${rank === 1 ? "bg-[#f3c56b] text-black" : ""}`}>{rank}</span>
              <Image src={`https://github.com/${user}.png`} alt="" width={44} height={44} className="size-11 shrink-0 rounded-full" />
              <span className="grid min-w-0 flex-1">
                <span className="font-semibold break-words">{user}</span>
                <span className="text-base break-words text-muted">{new Intl.ListFormat(language, { type: "unit" }).format(places.map((p) => placeIn(p, language).name))}</span>
              </span>
              <span className="shrink-0 font-semibold">{count("leaders.places", places.length)}</span>
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}
