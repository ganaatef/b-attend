import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // TeamLano mobile/web clock-in needs first-party geolocation. Camera and
  // microphone remain disabled until a reviewed feature explicitly needs them.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), interest-cohort=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-XSS-Protection", value: "1; mode=block" },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "object-src 'none'",
      "script-src 'self' 'unsafe-eval' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https://tile.openstreetmap.org",
      "font-src 'self' https://fonts.gstatic.com",
      "connect-src 'self'",
    ].join("; "),
  },
];

// Vercel has used both "1" and "true" in build environments over time.
const isVercel = process.env.VERCEL === "1" || process.env.VERCEL === "true";

const nextConfig: NextConfig = {
  ...(isVercel ? {} : { output: "standalone" as const }),
  // exceljs pulls in unzipper, whose S3 reader lazily requires @aws-sdk/client-s3.
  // Loading exceljs with Node's require keeps the bundler from failing on that
  // optional import; the app only writes workbooks and never uses the S3 reader.
  serverExternalPackages: ["exceljs"],
  reactStrictMode: true,
  // Leave forms carry a photo or PDF of a certificate (checked to <= 4 MB).
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
  typescript: {
    ignoreBuildErrors: false,
  },
  // The staff app for iPhone: a web build of mobile/ in public/app (mobile/tool/build_web.sh).
  async rewrites() {
    return [{ source: "/app", destination: "/app/index.html" }];
  },
  // The coaching pages are switched off: their texts were ready-made templates.
  async redirects() {
    return [
      { source: "/coach", destination: "/today", permanent: false },
      ...["/team-coach", "/team-coach/:path*", "/coach-library", "/daily-briefing"].map((source) => ({ source, destination: "/weekly", permanent: false })),
      ...["/admin/ai", "/admin/coach-library"].map((source) => ({ source, destination: "/admin", permanent: false })),
    ];
  },
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      // Admin PWA is online-only; its worker is restricted to the admin prefix.
      { source: "/admin-pwa/sw.js", headers: [{ key: "Service-Worker-Allowed", value: "/admin" }, { key: "Cache-Control", value: "no-cache" }] },
      { source: "/admin-pwa/manifest.webmanifest", headers: [{ key: "Content-Type", value: "application/manifest+json" }] },
      // Installed from /app, which has no slash at the end.
      { source: "/app/sw.js", headers: [{ key: "Service-Worker-Allowed", value: "/app" }, { key: "Cache-Control", value: "no-cache" }] },
      // The folder name carries the engine version, so it never changes.
      { source: "/app/canvaskit-:version/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
};

export default withNextIntl(nextConfig);
