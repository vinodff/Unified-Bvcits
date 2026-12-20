import { existsSync } from "node:fs";

// Frame directories are optional, gitignored assets. Do not request incomplete sets.
const hasFrames = (folder, count) => Array.from({ length: count }, (_, i) => i + 1)
  .every(i => existsSync(`public/${folder}/ezgif-frame-${String(i).padStart(3, "0")}.jpg`));

/** @type {import('next').NextConfig} */
const nextConfig = {
  // `next dev` and `next build` both write to distDir. Running a production
  // build while a dev server is up makes them fight over the same files, and
  // the build dies somewhere different every run — a missing chunk, a failed
  // rename of .next/export/500.html, a bogus TypeError during prerender.
  // Set NEXT_DIST_DIR to build into a separate directory instead of stopping
  // the dev server.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  reactStrictMode: true,
  async redirects() {
    return [{ source: "/campus", destination: "/", permanent: true }];
  },
  async headers() {
    return [{ source: "/mock-interview-room/:path*", headers: [
      { key: "Content-Security-Policy", value: "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; object-src 'none'; form-action 'self'" },
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "Permissions-Policy", value: "camera=(self), microphone=(self), fullscreen=(self), display-capture=(self)" },
    ] }];
  },
  devIndicators: false,
  turbopack: { root: process.cwd() },
  env: {
    NEXT_PUBLIC_HERO_FRAMES: String(hasFrames("hero-sequence", 162)),
    NEXT_PUBLIC_PLACEMENT_FRAMES: String(hasFrames("whiteai-sequence", 180)),
  },
  // The loopback demo runs alongside the main site. Keep its dev cache in memory.
  ...(process.env.NEXT_PUBLIC_DEMO_LOGINS === "1" && {
    experimental: { turbopackFileSystemCacheForDev: false },
  }),
  images: {
    qualities: [75, 80, 82, 95],
    remotePatterns: [
      { protocol: "https", hostname: "bvcits.edu.in" },
      { protocol: "https", hostname: "images.unsplash.com" },
      // Blog hero/section graphics live in the public `blog-media` Supabase
      // Storage bucket (see src/backend/marketing/blog/agents/image-agent.ts).
      // Scoped to the storage path so the wildcard host cannot be used to
      // proxy arbitrary files from any Supabase project.
      { protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" },
    ],
  },
  // `ws` must not be bundled. Webpack's minifier renames its internal `mask`/`unmask`
  // helpers and the frame masker then throws "t.mask is not a function" at runtime — which
  // surfaced as every Edge TTS call timing out and falling back to the lower-quality
  // Google voice, plus an uncaughtException in the server log.
  // PGlite (CampusBridge local database) ships a WASM Postgres plus data files it loads
  // from its own package directory, so it and the pg driver are required at runtime.
  serverExternalPackages: ["xlsx", "ws", "@electric-sql/pglite", "pg", "playwright-core"],
};

export default nextConfig;
