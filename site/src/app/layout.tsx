import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import { NAME, SITE, TAGLINE } from "@/lib/brand";
import "./globals.css";

const nunito = Nunito({ variable: "--font-nunito", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: `${NAME}: ${TAGLINE}`, template: `%s | ${NAME}` },
  description: TAGLINE,
  openGraph: { title: NAME, description: TAGLINE, url: SITE, siteName: NAME, type: "website" },
  twitter: { card: "summary_large_image", title: NAME, description: TAGLINE },
};
export const viewport: Viewport = { themeColor: "#102638" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={`${nunito.variable} antialiased`}><body>{children}</body></html>;
}
