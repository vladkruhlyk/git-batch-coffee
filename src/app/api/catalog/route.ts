import { NextResponse } from "next/server";
import { fetchRawProducts } from "@/cms/fetchers";

/**
 * Public product catalog for client components (search overlay, compare
 * page, cart price refresh). Proxies the cached WordPress read so the
 * browser never talks to WordPress directly.
 */
export async function GET() {
  try {
    const products = await fetchRawProducts();
    return NextResponse.json(products, {
      headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" },
    });
  } catch (err) {
    console.error("catalog fetch failed:", err);
    return NextResponse.json({ error: "catalog unavailable" }, { status: 502 });
  }
}
