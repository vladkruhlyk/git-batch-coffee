import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";

/**
 * WordPress → on-demand cache revalidation.
 *
 * The BATCH Headless plugin posts here whenever content is saved or
 * deleted: `{ "_type": "product", "slug": "kenya-samva" }` with the shared
 * secret in the `x-batch-secret` header. We purge the type-wide tag and,
 * when a slug is given, the per-document tag — matching the tags used by
 * `src/cms/fetchers.ts`.
 *
 * Setup: WordPress → «Налаштування сайту» → «Технічне»:
 *   URL оновлення сайту:    https://<domain>/api/revalidate
 *   Секрет оновлення сайту: same value as REVALIDATE_SECRET here.
 */

const ALLOWED_TYPES = new Set([
  "product",
  "banner",
  "category",
  "brewGuide",
  "journalPost",
  "teamMember",
  "promoCode",
  "siteSettings",
]);

function secretMatches(given: string | null, expected: string): boolean {
  if (!given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "Missing REVALIDATE_SECRET" },
      { status: 500 },
    );
  }
  if (!secretMatches(req.headers.get("x-batch-secret"), secret)) {
    return NextResponse.json({ error: "Invalid secret" }, { status: 401 });
  }

  let body: { _type?: string; slug?: string | null };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad JSON" }, { status: 400 });
  }
  const type = body?._type;
  if (!type || !ALLOWED_TYPES.has(type)) {
    return NextResponse.json({ error: "Unknown _type" }, { status: 400 });
  }

  // `expire: 0` drops the cached entry right away, so the very next visit
  // after an edit in WordPress renders fresh content. ("max" would serve
  // the stale page once more while regenerating in the background.)
  revalidateTag(type, { expire: 0 });
  if (body.slug) revalidateTag(`${type}:${body.slug}`, { expire: 0 });

  return NextResponse.json({ revalidated: true, type, slug: body.slug ?? null });
}
