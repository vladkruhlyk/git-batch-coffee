import type { NextConfig } from "next";

/** Host of the WordPress admin — product photos etc. are served from its
 *  media library, so next/image must be allowed to fetch from it. */
const wpHost = (() => {
  try {
    return new URL(process.env.WP_URL ?? "").hostname;
  } catch {
    return null;
  }
})();

const nextConfig: NextConfig = {
  // Self-contained server bundle for the SSH deploy (scripts/deploy.sh) —
  // same layout Hostinger's own builder produces. Off for local dev/build.
  ...(process.env.NEXT_STANDALONE ? { output: "standalone" as const } : {}),
  experimental: {
    // WordPress sits on shared hosting: prerender gently and retry a page
    // that hit a transient 5xx instead of failing the whole build.
    staticGenerationMaxConcurrency: 4,
    staticGenerationRetryCount: 3,
    // Shared hosting caps how many processes we may spawn — keep the
    // build to a couple of workers so it isn't killed mid-way.
    cpus: 2,
  },
  images: {
    remotePatterns: [
      ...(wpHost ? [{ protocol: "https" as const, hostname: wpHost }] : []),
      // Final admin address once DNS is switched.
      { protocol: "https", hostname: "cms.batchcoffeeroastery.com" },
    ],
  },
};

export default nextConfig;
