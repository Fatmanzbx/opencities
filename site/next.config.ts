import { join } from "node:path";
import type { NextConfig } from "next";

const dev = process.env.NODE_ENV === "development";
const open = [{ key: "Access-Control-Allow-Origin", value: "*" }];

const CREDITS = ["./public/places/index.json", "./public/places/credits.json"];

const config: NextConfig = {
  devIndicators: false,
  // Contributors' GitHub pictures come through this site, so visitors never contact GitHub.
  images: { remotePatterns: [{ protocol: "https", hostname: "github.com", pathname: "/*.png" }, { protocol: "https", hostname: "avatars.githubusercontent.com", pathname: "/u/**" }] },
  transpilePackages: ["opencities"],
  outputFileTracingRoot: join(import.meta.dirname, ".."),
  // The contributor pages, the certificates and the MCP server read these files when they answer.
  outputFileTracingIncludes: { "/contributors": CREDITS, "/contributors/**": CREDITS, "/certificates/**": [...CREDITS, "./assets/*.ttf", ...["geist-sans/Geist-Regular", "geist-sans/Geist-SemiBold", "geist-mono/GeistMono-Regular"].map((f) => `../node_modules/geist/dist/fonts/${f}.ttf`), "./.clips/**", "./public/brand/logo.png", "./public/places/**/preview.jpg"], "/api/mcp": ["./public/places/index.json", "./public/places/**/facts.json", "./public/places/**/edits.json"] },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: ["default-src 'self'", `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self'", "connect-src 'self'", "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'", "object-src 'none'"].join("; ") },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "microphone=(), camera=(), geolocation=()" },
        ],
      },
      // Anyone may load the cities and the viewer from their own site.
      { source: "/places/:path*", headers: [...open, { key: "Cache-Control", value: "public, max-age=3600, stale-while-revalidate=86400" }] },
      { source: "/opencities.js", headers: [...open, { key: "Cache-Control", value: "public, max-age=3600, stale-while-revalidate=86400" }] },
    ];
  },
  // The music is kept outside the repository, because its license doesn't let others reuse it.
  rewrites: async () => [{ source: "/music/:file", destination: "https://3aab9avraqevzutu.public.blob.vercel-storage.com/music/:file" }],
  turbopack: { root: join(import.meta.dirname, ".."), rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
};

export default config;
