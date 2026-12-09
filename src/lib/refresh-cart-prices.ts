import { fetchCatalog } from "./catalog-client";
import type { CartItem } from "./cart-store";
import { wholesaleUnitPrice } from "./wholesale";

/**
 * Re-fetch live Sanity prices for each line in the cart and return the
 * subset that have drifted from what's stored locally.
 *
 * Cart items snapshot the `unitPrice` at add-time, then sit in
 * localStorage forever. If admin bumps a price in Sanity between
 * "added to cart" and "open checkout", the customer would see the old
 * price in the cart drawer and the cart subtotal, then the order
 * would land in Supabase at … well, also the old price, since
 * createOrder uses cart.unitPrice. Either way it's inconsistent
 * with what's actually for sale.
 *
 * Calling this at checkout open ensures the customer sees today's
 * prices before they hit "Підтвердити". When prices have moved, the
 * UI surfaces a notice so the user knows the total changed under
 * them and isn't surprised.
 *
 * NOTE on trust: this refresh is DISPLAY-ONLY. The charge is computed
 * server-side in api/orders/create via lib/order-pricing.ts, which
 * re-fetches every line's price from Sanity (CDN-bypassed) and ignores
 * client prices entirely. This module just keeps what the customer
 * sees consistent with what the server will charge.
 */

interface RawWeight {
  grams: number;
  label: string;
  price: number;
  wholesalePrice?: number | null;
}

interface ProductPriceRow {
  slug: string;
  category?: string;
  weights?: RawWeight[];
}

export interface PriceRefreshResult {
  updatedItems: CartItem[];
  changed: Array<{
    id: string;
    name: string;
    weightLabel: string;
    oldPrice: number;
    newPrice: number;
  }>;
}

export async function refreshCartPrices(
  items: CartItem[],
): Promise<PriceRefreshResult> {
  if (items.length === 0) {
    return { updatedItems: [], changed: [] };
  }

  // Unique slugs — one round-trip total, no matter how many lines.
  const slugs = Array.from(new Set(items.map((i) => i.slug)));

  const slugSet = new Set(slugs);
  const rows: ProductPriceRow[] = (await fetchCatalog()).filter((p) =>
    slugSet.has(p.slug),
  );

  const rowBySlug = new Map(rows.map((r) => [r.slug, r]));

  const changed: PriceRefreshResult["changed"] = [];
  const updatedItems = items.map((item) => {
    const row = rowBySlug.get(item.slug);
    // Trim labels — the server's order-pricing lookup trims too, so a
    // stray space typed in the admin can't make the two disagree.
    const variant = row?.weights?.find(
      (w) => (w.label ?? "").trim() === item.weightLabel.trim(),
    );
    // Treat a 0 / negative / non-finite live price as "no valid price" and
    // keep the existing one, so a misconfigured price can't make a line free.
    const livePrice =
      variant && Number.isFinite(variant.price) && variant.price > 0
        ? variant.price
        : null;
    // Same rule as lib/order-pricing.ts (shared wholesaleUnitPrice).
    const liveWholesale = variant
      ? wholesaleUnitPrice(row?.category, row?.weights, variant)
      : (item.wholesaleUnitPrice ?? null);
    const priceChanged = livePrice != null && livePrice !== item.unitPrice;
    const wholesaleChanged = liveWholesale !== (item.wholesaleUnitPrice ?? null);
    // Pack weight drives the 3 kg wholesale threshold — keep it in sync
    // too (e.g. a 249 g typo fixed in the admin to 250 g).
    const liveGrams =
      variant && Number.isFinite(variant.grams) && variant.grams > 0
        ? variant.grams
        : item.weightGrams;
    const gramsChanged = liveGrams !== item.weightGrams;
    if (!priceChanged && !wholesaleChanged && !gramsChanged) return item;
    if (priceChanged) {
      changed.push({
        id: item.id,
        name: item.name,
        weightLabel: item.weightLabel,
        oldPrice: item.unitPrice,
        newPrice: livePrice!,
      });
    }
    return {
      ...item,
      unitPrice: livePrice ?? item.unitPrice,
      wholesaleUnitPrice: liveWholesale,
      weightGrams: liveGrams,
    };
  });

  return { updatedItems, changed };
}

/**
 * Apply refreshed PRICES onto the CURRENT store items, matched by line
 * id. The refresh runs async (~100-500ms); if the customer edited the
 * cart meanwhile, blindly replacing the store with the stale snapshot
 * would undo their edits (quantity changes, removed/added lines). This
 * merge keeps the live items as the source of truth and only carries
 * over the refreshed unitPrice / wholesaleUnitPrice.
 */
export function mergeRefreshedPrices(
  current: CartItem[],
  refreshed: CartItem[],
): CartItem[] {
  const byId = new Map(refreshed.map((i) => [i.id, i]));
  return current.map((item) => {
    const upd = byId.get(item.id);
    if (!upd) return item;
    if (
      upd.unitPrice === item.unitPrice &&
      upd.wholesaleUnitPrice === item.wholesaleUnitPrice &&
      upd.weightGrams === item.weightGrams
    ) {
      return item;
    }
    return {
      ...item,
      unitPrice: upd.unitPrice,
      wholesaleUnitPrice: upd.wholesaleUnitPrice,
      weightGrams: upd.weightGrams,
    };
  });
}
