import { certificate } from "@/lib/certificate";
import { contributors, findWork, worksOf } from "@/lib/contributors";

// The newest ones are drawn with the site, so the crawlers of LinkedIn and others never wait. The rest are drawn when someone first asks, and all are kept for a day.
const AHEAD = 100;
export const dynamic = "force-static";
export const revalidate = 86400;
export const maxDuration = 60;
export const generateStaticParams = async () => (await contributors()).flatMap(worksOf).slice(0, AHEAD).map((w) => ({ path: `${w.path}.jpg`.split("/") }));

export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.map(decodeURIComponent).join("/"), work = path.endsWith(".jpg") ? await findWork(path.slice(0, -4)) : undefined;
  if (!work) return new Response("There is no certificate here.", { status: 404 });
  return new Response(new Uint8Array(await certificate(work)), { headers: { "Content-Type": "image/jpeg" } });
}
