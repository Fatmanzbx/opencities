import type { Metadata } from "next";
import { Leaderboard } from "@/components/leaderboard";
import { People } from "@/components/people";
import { NAME } from "@/lib/brand";
import { contributors } from "@/lib/contributors";
import { leaders } from "@/lib/leaders";

const title = "Leaderboard", description = "Who has added the most places to OpenCities, the open-source 3D map.", images = ["/opengraph-image.jpg"];
export const metadata: Metadata = { title, description, alternates: { canonical: "/contributors/leaderboard" }, openGraph: { title: `${NAME} leaderboard`, description, url: "/contributors/leaderboard", siteName: NAME, type: "website", images }, twitter: { card: "summary_large_image", title: `${NAME} leaderboard`, description, images } };
export const revalidate = 3600;

export default async function Page() {
  return <People tab="/contributors/leaderboard"><Leaderboard leaders={leaders(await contributors())} /></People>;
}
