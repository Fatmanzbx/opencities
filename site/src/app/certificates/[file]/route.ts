import { certificate } from "@/lib/certificate";
import { findContributor } from "@/lib/contributors";

// Drawn the first time someone asks for it, then kept.
export const dynamic = "force-static";
export const revalidate = 3600;
export const generateStaticParams = () => [];

export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params, person = file.endsWith(".jpg") ? await findContributor(file.slice(0, -4)) : undefined;
  if (!person) return new Response("There is no certificate here.", { status: 404 });
  return new Response(new Uint8Array(await certificate(person.certificate)), { headers: { "Content-Type": "image/jpeg" } });
}
