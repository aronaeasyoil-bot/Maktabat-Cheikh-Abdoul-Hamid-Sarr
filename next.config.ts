import type { NextConfig } from "next";

const csp = [
  "default-src 'self'", `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`, "style-src 'self' 'unsafe-inline'",
  "img-src 'self' https: data: blob:", "font-src 'self'", "media-src 'self' https://*.r2.cloudflarestorage.com", "connect-src 'self'",
  "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join("; ");

export default {
  poweredByHeader: false,
  devIndicators: false,
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  outputFileTracingIncludes: { "/*": ["server/catalog.json"], "/api/stream/[[]id[]]": ["assets/videos/*.mp4"] },
  outputFileTracingExcludes: { "/*": ["node_modules/@electric-sql/**", "WhatsApp*", "*.jpeg"] },
  images: { formats: ["image/avif", "image/webp"], qualities: [75, 85], minimumCacheTTL: 2678400 },
  async headers() {
    return [
      { source: "/(.*)", headers: [
        { key: "Content-Security-Policy", value: csp }, { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }, { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ] },
      { source: "/assets/(.*)", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
  async redirects() {
    return [
      { source: "/mediatheque", destination: "/bibliotheque", permanent: true },
      { source: "/compte", destination: "/profil", permanent: true },
      { source: "/:page(index|mediatheque|bibliotheque|compte|admin).html", destination: "/", permanent: true },
    ];
  },
} satisfies NextConfig;
