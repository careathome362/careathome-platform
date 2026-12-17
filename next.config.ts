import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";
/** The private bucket's origin: browsers upload credential files straight to it with a signed URL. */
function storageOrigin() {
  try {
    const url = new URL(process.env.AWS_ENDPOINT_URL_S3 ?? "");
    return url.protocol === "https:" ? url.origin : "";
  } catch {
    return "";
  }
}
const safepay = "https://getsafepay.com https://sandbox.api.getsafepay.com";
/**
 * Defence in depth (docs/SECURITY_STANDARDS.md). Scripts may only come from this site, so an
 * injected tag cannot load code from elsewhere. Next.js still needs inline scripts until a
 * nonce-based policy replaces 'unsafe-inline'; development also needs 'unsafe-eval'.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.googleusercontent.com",
  "font-src 'self' data:",
  `connect-src 'self' ${storageOrigin()}`.trim(),
  "worker-src 'self'",
  "manifest-src 'self'",
  "media-src 'self'",
  `frame-src ${safepay}`,
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  `form-action 'self' ${safepay}`,
  ...(dev ? [] : ["upgrade-insecure-requests"]),
].join("; ");
const config: NextConfig = {
  env: {
    NEXT_PUBLIC_APP_VERSION:
      process.env.VERCEL_GIT_COMMIT_SHA || `local-${Date.now()}`,
  },
  poweredByHeader: false,
  images: { formats: ["image/avif", "image/webp"] },
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  serverExternalPackages: ["playwright", "@sparticuz/chromium"],
  outputFileTracingIncludes: {
    "/api/reports/*/pdf": [
      "./node_modules/@sparticuz/chromium/bin/**/*",
      "./node_modules/playwright-core/**/*",
    ],
    "/api/payments/*/receipt": [
      "./node_modules/@sparticuz/chromium/bin/**/*",
      "./node_modules/playwright-core/**/*",
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          {
            key: "Permissions-Policy",
            value:
              "camera=(), microphone=(), geolocation=(self), payment=(), usb=(), browsing-topics=(), interest-cohort=()",
          },
          // Two years of HTTPS-only, including subdomains (browsers ignore it over plain HTTP).
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains",
          },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
          { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
          { key: "Origin-Agent-Cluster", value: "?1" },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          { key: "Service-Worker-Allowed", value: "/" },
          {
            key: "Content-Security-Policy",
            value: "default-src 'self'; script-src 'self'; connect-src 'self'",
          },
        ],
      },
    ];
  },
};
export default config;
