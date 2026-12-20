import type { NextConfig } from "next";

/**
 * Security headers.
 * EMBED_ALLOWED_ORIGINS: space-separated origins allowed to embed this site in an <iframe>
 *   (e.g. "https://www.mako-bouzu.com"). Unset = no site may embed it.
 */
// The artist's portfolio may always embed the work; EMBED_ALLOWED_ORIGINS adds more.
const origins = ["https://www.mako-bouzu.com", "https://mako-bouzu.com", ...(process.env.EMBED_ALLOWED_ORIGINS ?? "").split(/[\s,]+/).filter(Boolean)];
const frameAncestors = origins.length ? `'self' ${origins.join(" ")}` : "'self'";

// The app makes no network requests after load: no analytics, no API, no third-party scripts.
const csp = [
  "default-src 'self'",
  // Next.js inlines small bootstrap scripts; there is no user-generated HTML, so 'unsafe-inline' is the pragmatic choice here.
  "script-src 'self' 'unsafe-inline'" + (process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""),
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "media-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  `frame-ancestors ${frameAncestors}`,
].join("; ");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
