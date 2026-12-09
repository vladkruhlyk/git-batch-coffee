import type { RawProduct } from "@/cms/adapters";

/** Browser-side read of the product catalog (via /api/catalog). */
export async function fetchCatalog(): Promise<RawProduct[]> {
  const res = await fetch("/api/catalog");
  if (!res.ok) throw new Error(`catalog ${res.status}`);
  return (await res.json()) as RawProduct[];
}
