import { join } from "node:path";
import type { NextConfig } from "next";
import { MOVED } from "./src/lib/moved.ts";

const dev = process.env.NODE_ENV === "development";
/** Where visits to opencities.dev are counted. Not set in forks and local copies, which send nothing. */
const counts = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN && process.env.NEXT_PUBLIC_POSTHOG_HOST ? ` ${process.env.NEXT_PUBLIC_POSTHOG_HOST}` : "";
/** Where people who roam meet each other, from live/. Not set in forks and local copies, which connect to nothing. */
const live = process.env.NEXT_PUBLIC_LIVE_URL ? ` ${new URL(process.env.NEXT_PUBLIC_LIVE_URL).origin}` : "";
const open = [{ key: "Access-Control-Allow-Origin", value: "*" }];

/** What a tour badge is drawn from. */
const BADGES = ["./public/places/index.json", "./public/places/*/*/place.json", "./public/places/*/*/preview.jpg", "./public/brand/logo-large.webp", "./assets/*.ttf", "../node_modules/geist/dist/fonts/geist-sans/Geist-Regular.ttf", "../node_modules/geist/dist/fonts/geist-sans/Geist-SemiBold.ttf", "../node_modules/@expo-google-fonts/noto-*/400Regular/*.ttf"];
const CREDITS = ["./public/places/index.json", "./public/places/credits.json", "./public/places/works.json"];

/** GitHub usernames that changed, from the old one to the new one. */
const RENAMED = { Fatmanzbx: "zhou-boxuan" };

const config: NextConfig = {
  devIndicators: false,
  // Contributors' GitHub pictures come through this site, so visitors never contact GitHub.
  images: { remotePatterns: [{ protocol: "https", hostname: "github.com", pathname: "/*.png" }, { protocol: "https", hostname: "avatars.githubusercontent.com", pathname: "/u/**" }] },
  transpilePackages: ["opencities", "opencities-live"],
  outputFileTracingRoot: join(import.meta.dirname, ".."),
  // The contributor pages, the certificates and the MCP server read these files when they answer.
  outputFileTracingIncludes: { "/api/contributors": CREDITS, "/contributors": CREDITS, "/contributors/**": CREDITS, "/certificates/**": [...CREDITS, "./assets/*.ttf", "../node_modules/geist/dist/fonts/geist-sans/Geist-Regular.ttf", "../node_modules/geist/dist/fonts/geist-sans/Geist-SemiBold.ttf", "./public/brand/logo-large.webp", "./public/places/**/preview.jpg"], "/tours/**": ["./public/places/index.json", "./public/places/*/*/place.json"], "/passport": ["./public/places/index.json"], "/badges/**": BADGES, "/api/here": ["./public/places/index.json"], "/api/more": ["./public/places/index.json", "./public/places/**/facts.json", "./public/places/**/about/*.json"], "/api/mcp": ["./public/places/index.json", "./public/places/**/facts.json", "./public/places/**/edits.json"] },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: ["default-src 'self'", `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self'", `connect-src 'self' blob:${counts}${live}`, "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'", "object-src 'none'"].join("; ") },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "microphone=(), camera=(), geolocation=(self)" },
        ],
      },
      // Anyone may load the cities and the viewer from their own site.
      { source: "/places/:path*", headers: [...open, { key: "Cache-Control", value: "public, max-age=3600, stale-while-revalidate=86400" }] },
      // These say which files and neighbors a map has, so an old copy would hide a new city.
      ...["/places/regions.json", "/places/:country/:place/place.json"].map((source) => ({ source, headers: [{ key: "Cache-Control", value: "public, max-age=0, must-revalidate" }] })),
      // A folder of squares is named after what is in it, so its files never change.
      { source: "/places/:country/:place/squares/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      ...["/opencities.js", "/viewer/:file", "/drive/:file"].map((source) => ({ source, headers: [...open, { key: "Cache-Control", value: "public, max-age=3600, stale-while-revalidate=86400" }] })),
    ];
  },
  // Addresses from before December 2026, which began with a country, and contributors who changed their GitHub username. Links people already shared still work.
  redirects: async () => [...MOVED.map(([source, destination]) => ({ source, destination, permanent: true })), ...Object.entries(RENAMED).flatMap(([was, now]) => [["/contributors/", "/:rest*"], ["/certificates/", ".jpg"], ["/certificates/", "/:rest*"]].map(([page, rest]) => ({ source: `${page}${was}${rest}`, destination: `${page}${now}${rest}`, permanent: true })))],
  // The music and avatars are kept outside the repository, because their licenses don't let others reuse them.
  rewrites: async () => ["/music/:path*", "/avatars/:path*"].map((source) => ({ source, destination: `https://3aab9avraqevzutu.public.blob.vercel-storage.com${source}` })),
  turbopack: { root: join(import.meta.dirname, ".."), rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
};

export default config;
