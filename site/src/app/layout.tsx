import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { GeistSerifRegular } from "geist/font/serif/regular";
import { LanguageLoader } from "@/components/text";
import { NAME, SITE, TAGLINE } from "@/lib/brand";
import { EARLY } from "@/lib/language";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: `${NAME}: ${TAGLINE}`, template: `%s | ${NAME}` },
  description: TAGLINE,
  openGraph: { title: NAME, description: TAGLINE, url: SITE, siteName: NAME, type: "website" },
  twitter: { card: "summary_large_image", title: NAME, description: TAGLINE },
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ffffff" }, { media: "(prefers-color-scheme: dark)", color: "#000000" }] };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable} ${GeistSerifRegular.variable} antialiased`}><body><script dangerouslySetInnerHTML={{ __html: EARLY }} />{children}<LanguageLoader /></body></html>;
}
