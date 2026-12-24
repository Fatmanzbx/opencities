import { type Language, OTHERS } from "@/lib/language";
import { metaIn } from "@/lib/meta";

/** The home page in another language, such as /zh. */
export const dynamicParams = false;
export const generateStaticParams = () => OTHERS.map((country) => ({ country }));
export const generateMetadata = async ({ params }: { params: Promise<{ country: string }> }) => metaIn((await params).country as Language, "/");
export { default } from "../page";
