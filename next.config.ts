import withSerwistInit from "@serwist/next";
import type { NextConfig } from "next";

const withSerwist = withSerwistInit({
  swSrc: "src/sw.ts",
  swDest: "public/sw.js",
  additionalPrecacheEntries: [{ url: "/offline", revision: "offline-v1" }],
  disable: process.env.NODE_ENV === "development",
  // By default the page reloads when the connection returns, which would lose a note that is still being typed.
  reloadOnOnline: false,
});

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The PDF library reads its own data files, so it is loaded from node_modules instead of being bundled.
  serverExternalPackages: ["pdfkit"],
  async headers() {
    const securityHeaders = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Frame-Options", value: "DENY" },
    ];
    // Portal HTML and API responses stay out of the browser HTTP cache.
    // The service worker may cache the shell assets and the offline page only.
    const uncached = [{ key: "Cache-Control", value: "no-store" }];

    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/", headers: uncached },
      {
        source:
          "/((?!_next/static|_next/image|icons/|sw\\.js$|offline$|manifest\\.webmanifest$).*)",
        headers: uncached,
      },
    ];
  },
};

export default withSerwist(nextConfig);
