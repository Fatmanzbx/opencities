import { contributors } from "@/lib/contributors";

// How many people have contributed, and the newest few, for the home page. They are the people on the contributors page, and it updates as often.
export const dynamic = "force-static", revalidate = 3600;

export async function GET() {
  const people = await contributors();
  return Response.json({ total: people.length, newest: people.slice(0, 5).map((c) => c.user) });
}
