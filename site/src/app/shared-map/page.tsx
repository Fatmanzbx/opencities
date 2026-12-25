import { notFound } from "next/navigation";
import { SharedMap } from "@/components/shared-map";

export const metadata = { title: "Shared map test", robots: { index: false, follow: false } };

/** A page for comparing the shared map with today's. It works only on your own computer, after `npm run tiles`. */
export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <SharedMap />;
}
