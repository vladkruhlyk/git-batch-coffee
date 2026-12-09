import type { Product } from "@/data/products";

/**
 * Wholesale pricing — single source of truth.
 *
 * Rule: order 3+ kilograms of any single coffee SKU and the per-kilo
 * price drops by 15%. Shown as an informational badge on the card and
 * a dark accent card on the PDP. Not yet auto-applied at checkout —
 * that's a follow-up once the order flow is real.
 *
 * Eligibility: only products that ship in a 1000g pack qualify
 * (`beans` + the ground house blend). Drip, capsules, gear, gifts,
 * grinders return null.
 */
export const WHOLESALE_DISCOUNT_PERCENT = 15;
export const WHOLESALE_MIN_KG = 3;

/** Wholesale per-kg price for a single coffee, or null if the SKU
 *  doesn't sell in kilo packs.
 *
 *  Prefers an explicit `wholesalePrice` on the 1 kg variant (set by
 *  the roaster — their per-kg wholesale rate). Falls back to the
 *  computed −15% off retail when none is given. */
export function getWholesalePerKg(product: Product): number | null {
  const kgVariant = product.weights.find((w) => w.grams === 1000);
  if (!kgVariant) return null;
  if (kgVariant.wholesalePrice && kgVariant.wholesalePrice > 0) {
    return Math.round(kgVariant.wholesalePrice);
  }
  return Math.round(kgVariant.price * (1 - WHOLESALE_DISCOUNT_PERCENT / 100));
}

interface WholesaleVariant {
  grams: number;
  price: number;
  wholesalePrice?: number | null;
}

/**
 * Wholesale price for ONE pack of a coffee variant, or null when the
 * product isn't wholesale-eligible (only coffee beans are — drip boxes,
 * gear, grinders and gift cards never are).
 *
 * Shared by the cart (display) and lib/order-pricing.ts (charge), so the
 * two can never disagree. Resolution order:
 *   1. the variant's own wholesalePrice, if set and below retail;
 *   2. the 1 kg variant's wholesalePrice scaled to this pack's weight;
 *   3. −WHOLESALE_DISCOUNT_PERCENT off this pack's retail price.
 */
export function wholesaleUnitPrice(
  category: string | undefined,
  weights: readonly WholesaleVariant[] | undefined,
  variant: WholesaleVariant,
): number | null {
  if (category !== "beans") return null;
  if (!Number.isFinite(variant.price) || variant.price <= 0) return null;
  const own = variant.wholesalePrice;
  if (own && own > 0 && own < variant.price) return Math.round(own);
  const kg = weights?.find((w) => w.grams === 1000);
  if (
    kg?.wholesalePrice &&
    kg.wholesalePrice > 0 &&
    kg.wholesalePrice < kg.price &&
    variant.grams > 0
  ) {
    return Math.round((kg.wholesalePrice * variant.grams) / 1000);
  }
  return Math.round(variant.price * (1 - WHOLESALE_DISCOUNT_PERCENT / 100));
}
