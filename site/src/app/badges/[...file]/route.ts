import { badge, findBadge } from "@/lib/badge";

// Drawn the first time someone asks for it, then kept. It depends only on the place and the language.
export const dynamic = "force-static";
export const generateStaticParams = () => [];

export async function GET(_: Request, { params }: { params: Promise<{ file: string[] }> }) {
  const file = (await params).file, last = file.at(-1)!, b = last.endsWith(".jpg") ? await findBadge([...file.slice(0, -1), last.slice(0, -4)]) : null;
  if (!b) return new Response("There is no badge here.", { status: 404 });
  return new Response(new Uint8Array(await badge(b)), { headers: { "Content-Type": "image/jpeg" } });
}
