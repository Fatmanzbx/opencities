"use client";
import Image from "next/image";
import Link from "next/link";
import { type Listed, placeIn } from "@/lib/brand";
import { localeOf } from "@/lib/language";
import type { Leader } from "@/lib/leaders";
import { Paged } from "./paged";
import { useText } from "./text";

/** Who has added the most places. */
export function Leaderboard({ leaders }: { leaders: Leader<Listed>[] }) {
  const { count, language } = useText();
  if (!leaders.length) return null;
  return (
    <Paged ordered ids={leaders.map((l) => l.user)} className="grid gap-2 pt-6">
      {leaders.map(({ user, rank, places }) => (
        <li key={user}>
          <Link href={`/contributors#${user}`} className="flex items-center gap-3 rounded-lg bg-surface px-3 py-3 hover:brightness-95 sm:gap-4 sm:px-4">
            <span className={`grid size-9 shrink-0 place-items-center rounded-full font-semibold tabular-nums ${rank === 1 ? "bg-[#f3c56b] text-black" : ""}`}>{rank}</span>
            <Image src={`https://github.com/${user}.png`} alt="" width={44} height={44} className="size-11 shrink-0 rounded-full" />
            <span className="grid min-w-0 flex-1">
              <span className="font-semibold break-words">{user}</span>
              <span className="text-base break-words text-muted">{new Intl.ListFormat(localeOf(language), { type: "unit" }).format(places.map((p) => placeIn(p, language).name))}</span>
            </span>
            <span className="shrink-0 font-semibold">{count("leaders.places", places.length)}</span>
          </Link>
        </li>
      ))}
    </Paged>
  );
}
