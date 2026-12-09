import { withRetry } from "@/lib/retry";

/**
 * Thin client for the WordPress admin (BATCH Headless plugin).
 *
 * WordPress is only the CMS: it stores products, banners, texts, etc. and
 * serves them as JSON at `${WP_URL}/wp-json/batch/v1/...` in the same
 * shapes Sanity used to return, so `./adapters` work unchanged.
 *
 * Server-only — the URL and the application password never reach the
 * browser. Client components go through `/api/catalog`.
 */

const WP_URL = (process.env.WP_URL ?? "").replace(/\/$/, "");

/** Fallback freshness for cached CMS reads. Edits in WordPress refresh the
 *  site instantly via the /api/revalidate ping, so this only matters if a
 *  ping is lost — kept long to avoid needless background regeneration. */
export const CMS_REVALIDATE_SECONDS = 3600;

type WpFetchOptions =
  | { tags: string[]; revalidate?: number; auth?: boolean; fresh?: false }
  | { fresh: true; auth?: boolean };

function authHeader(): Record<string, string> {
  const user = process.env.WP_USER;
  const pass = process.env.WP_APP_PASSWORD;
  if (!user || !pass) throw new Error("Missing WP_USER / WP_APP_PASSWORD");
  return {
    Authorization: "Basic " + Buffer.from(`${user}:${pass}`).toString("base64"),
  };
}

/**
 * GET a `batch/v1` endpoint. `fresh: true` bypasses every cache (money
 * paths: order pricing). Otherwise the response is cached under `tags`.
 */
export async function wpGet<T>(path: string, opts: WpFetchOptions): Promise<T> {
  if (!WP_URL) throw new Error("Missing WP_URL env var");
  const init: RequestInit = {
    headers: { Accept: "application/json", ...(opts.auth ? authHeader() : {}) },
    ...(opts.fresh
      ? { cache: "no-store" as const }
      : {
          next: {
            tags: opts.tags,
            revalidate: opts.revalidate ?? CMS_REVALIDATE_SECONDS,
          },
        }),
  };
  // Shared hosting occasionally answers a burst of parallel requests with
  // a 5xx (seen during builds) — retry those; 4xx are real answers.
  const res = await withRetry(async () => {
    const r = await fetch(`${WP_URL}/wp-json/batch/v1${path}`, init);
    if (r.status >= 500) throw new Error(`WordPress ${r.status} for ${path}`);
    return r;
  }, 4, 400);
  if (!res.ok) {
    throw new Error(`WordPress ${res.status} for ${path}`);
  }
  // WordPress sends an EMPTY body for a `null` result (unknown slug / promo
  // code), so treat "" as null rather than letting JSON.parse throw.
  const text = await res.text();
  return (text.trim() === "" ? null : JSON.parse(text)) as T;
}
