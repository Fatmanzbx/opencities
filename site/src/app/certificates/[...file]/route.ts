import { certificate } from "@/lib/certificate";
import { findCertificate } from "@/lib/contributors";

// Drawn the first time someone asks for it, then kept.
export const dynamic = "force-static";
export const revalidate = 3600;
export const generateStaticParams = () => [];

export async function GET(_: Request, { params }: { params: Promise<{ file: string[] }> }) {
  const file = (await params).file.join("/"), work = file.endsWith(".jpg") ? await findCertificate(file.slice(0, -4)) : undefined;
  if (!work) return new Response("There is no certificate here.", { status: 404 });
  return new Response(new Uint8Array(await certificate(work)), { headers: { "Content-Type": "image/jpeg" } });
}
