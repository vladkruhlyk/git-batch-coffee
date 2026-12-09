"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ShoppingBag } from "lucide-react";
import { useState } from "react";
import { TasteMeters } from "./taste-meters";
import { QuantityStepper } from "./quantity-stepper";
import {
  getWholesalePerKg,
  WHOLESALE_MIN_KG,
  wholesaleUnitPrice,
} from "@/lib/wholesale";
import { formatPrice, cn } from "@/lib/utils";
import { EASING } from "@/lib/easing";
import { useAddToCart } from "@/lib/use-add-to-cart";
import { useCartWholesaleKg } from "@/lib/cart-store";
import type { Product } from "@/data/products";

interface ProductCardProps {
  product: Product;
  /** Compact density (mobile 2-up grid). Hides secondary details below
   *  the `sm` breakpoint — taste meters, notes, variant pills, quantity
   *  stepper, wholesale lines — leaving image + name + price + add. On
   *  `sm` and up everything shows regardless (the card is wide enough). */
  compact?: boolean;
}

/**
 * Product card — interactive commerce tile for grid listings.
 *
 * Structure (onelove-inspired, adapted to BATCH's rounded + neutral palette):
 *   - process chip on image (bottom-left)
 *   - taste meters strip (3 × 5 dots)
 *   - title + tasting notes line
 *   - interactive weight pills — price reflects the selected weight
 *   - interactive roast pills — when the product offers multiple profiles
 *   - price + quick add-to-cart button (uses current selections)
 */
export function ProductCard({ product, compact = false }: ProductCardProps) {
  // Tailwind class that hides an element below `sm` only when this card
  // is in compact (mobile 2-up) mode. Empty string otherwise so the
  // element always shows.
  const hideCompact = compact ? "max-sm:hidden" : "";
  const [weightIndex, setWeightIndex] = useState(0);
  const [roastIndex, setRoastIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const addToCart = useAddToCart();
  // Wholesale counts ALL coffee in the cart — kg already there are added
  // to the current selection below.
  const cartKg = useCartWholesaleKg();

  // A product with no weight variants is misconfigured (the Sanity
  // schema requires ≥1, but a draft / bad import could slip through).
  // Bail before we index into an empty array and crash the whole grid.
  const weight = product.weights[weightIndex];
  if (!weight) return null;
  const roast = product.roasts?.[roastIndex];
  const hasRoasts = (product.roasts?.length ?? 0) > 0;

  // Wholesale state — derived from current weight × quantity. If the
  // total reaches the 3kg threshold and the SKU sells in kilo packs,
  // the displayed price drops to the wholesale rate and we show a
  // success badge. Below threshold we surface a hint line so the buyer
  // knows the offer exists.
  const wholesalePerKg = getWholesalePerKg(product); // display only
  const packWholesale = wholesaleUnitPrice(
    product.category,
    product.weights,
    weight,
  );
  const currentKg = (weight.grams * quantity) / 1000;
  const wholesaleEligible =
    packWholesale !== null && currentKg + cartKg >= WHOLESALE_MIN_KG;
  const retailTotal = weight.price * quantity;
  // Round PER UNIT then multiply — identical to getEffectiveItems in the
  // cart store. Rounding the whole total once instead diverges by a few
  // UAH for odd per-kg prices, so the card would show a different total
  // than the cart/checkout. Keep the two formulas in lockstep.
  const wholesaleUnit = wholesaleEligible ? packWholesale : null;
  const wholesaleTotal = wholesaleUnit !== null ? wholesaleUnit * quantity : null;
  const displayPrice = wholesaleTotal ?? retailTotal;
  const savings = wholesaleTotal ? retailTotal - wholesaleTotal : 0;

  // Pass the click event so useAddToCart can grab the button rect for the
  // fly-to-cart ghost. Without an event, the hook falls back to opening
  // the drawer for feedback.
  const handleAddToCart = (e: React.MouseEvent<HTMLButtonElement>) => {
    addToCart(product, { weightIndex, roast, quantity }, e);
  };

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-[var(--radius-xl)] border border-[var(--color-border-default)] bg-[var(--color-bg-primary)] transition-colors duration-500 hover:border-[var(--color-border-strong)]">
      {/* Image — whole top half is a link for usability */}
      <Link
        href={`/shop/${product.slug}`}
        className="relative block aspect-square overflow-hidden bg-[var(--color-bg-secondary)]"
        aria-label={product.name}
      >
        <motion.div
          whileHover={{ scale: 1.04 }}
          transition={{ duration: 0.9, ease: EASING.smooth }}
          className="absolute inset-0"
        >
          <div
            aria-hidden
            className="absolute inset-0 bg-cover bg-center bg-no-repeat"
            style={{ backgroundImage: product.gallery[0] }}
          />
          <div
            aria-hidden
            className="absolute inset-0 opacity-[0.1] mix-blend-overlay"
            style={{
              backgroundImage:
                "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
            }}
          />
        </motion.div>

        {/* Badge top-left */}
        {product.badge && (
          <span className="absolute top-4 left-4 inline-flex items-center rounded-full bg-[var(--color-bg-primary)] px-3 py-1.5 text-[10px] tracking-[0.22em] uppercase text-[var(--color-text-primary)]">
            {product.badge}
          </span>
        )}

      </Link>

      {/* Body */}
      <div
        className={cn(
          "flex flex-1 flex-col gap-5 p-5 lg:p-6",
          compact && "max-sm:gap-3 max-sm:p-4",
        )}
      >
        {product.meters && (
          <div className={hideCompact}>
            <TasteMeters meters={product.meters} variant="bar-compact" />
          </div>
        )}

        <Link href={`/shop/${product.slug}`} className="group/title block">
          <h3
            className={cn(
              "font-display text-xl lg:text-[22px] font-semibold leading-[1.1] tracking-[-0.02em] transition-opacity duration-300 group-hover/title:opacity-60",
              compact && "max-sm:text-base",
            )}
          >
            {product.name}
          </h3>
          <p
            className={cn(
              "mt-1.5 text-sm leading-snug text-[var(--color-text-secondary)]",
              hideCompact,
            )}
          >
            {product.notes?.length
              ? product.notes.join(", ")
              : product.shortDescription}
          </p>
        </Link>

        {/* Interactive variant pills */}
        <div className={cn("flex flex-col gap-2.5", hideCompact)}>
          {/* Weights — always shown (every product has at least one). */}
          <div className="flex flex-wrap gap-2">
            {product.weights.map((w, i) => (
              <VariantPill
                key={w.label}
                active={i === weightIndex}
                onClick={() => setWeightIndex(i)}
              >
                {w.label}
              </VariantPill>
            ))}
          </div>
          {/* Roasts — omitted for non-coffee products. */}
          {hasRoasts && (
            <div className="flex flex-wrap gap-2">
              {product.roasts!.map((r, i) => (
                <VariantPill
                  key={r}
                  active={i === roastIndex}
                  onClick={() => setRoastIndex(i)}
                  // single-option roast → keep visible but not interactive
                  disabled={product.roasts!.length === 1}
                >
                  {r}
                </VariantPill>
              ))}
            </div>
          )}
        </div>

        {/* Price + qty + add. The qty stepper sits between the price and
            the cart button so the eye reads "ціна × кількість → додати"
            left-to-right. Compact size keeps the row from outgrowing the
            card on narrow grids. */}
        <div className="mt-auto flex flex-col gap-1.5 pt-2">
          <div className="flex items-center justify-between gap-3">
            {/* Price stack — wholesale puts the retail figure on its own
                line below so the row never outgrows the card width.
                Without stacking, 12kg-level prices (5 digits each side)
                crash into the stepper. */}
            <div className="flex flex-col min-w-0 leading-none">
              <span className="font-display text-xl font-semibold tabular-nums tracking-tight">
                {formatPrice(displayPrice)}
              </span>
              {wholesaleTotal && (
                <span className="mt-1 text-[11px] text-[var(--color-text-muted)] line-through tabular-nums">
                  {formatPrice(retailTotal)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <div className={hideCompact}>
                <QuantityStepper
                  size="compact"
                  value={quantity}
                  onChange={setQuantity}
                />
              </div>
              <button
                type="button"
                onClick={handleAddToCart}
                aria-label={`Додати ${product.name} (${weight.label}${roast ? `, ${roast}` : ""}) × ${quantity} у кошик`}
                className="grid h-11 w-11 place-items-center rounded-full bg-[var(--color-text-primary)] text-[var(--color-text-inverse)] transition-opacity duration-300 hover:opacity-80"
              >
                <ShoppingBag className="h-[18px] w-[18px]" strokeWidth={1.6} />
              </button>
            </div>
          </div>

          {/* Wholesale state line. Two states, both compact, both
              attached to the price row so there's no floating orphan: */}
          {packWholesale !== null && !wholesaleTotal && (
            <p className={cn("text-[10px] tracking-[0.18em] uppercase text-[var(--color-text-muted)]", hideCompact)}>
              Гурт від {WHOLESALE_MIN_KG} кг —{" "}
              <span className="text-[var(--color-text-primary)] font-medium tabular-nums">
                {wholesalePerKg !== null
                  ? `${formatPrice(wholesalePerKg)}/кг`
                  : `${formatPrice(packWholesale)} / ${weight.label}`}
              </span>
            </p>
          )}
          {wholesaleTotal && (
            <p className={cn("inline-flex items-center gap-2 text-[10px] tracking-[0.18em] uppercase text-emerald-700", hideCompact)}>
              ✓ Гуртова знижка{" "}
              <span className="tabular-nums">−{formatPrice(savings)}</span>
            </p>
          )}
        </div>
      </div>
    </article>
  );
}

interface VariantPillProps {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

function VariantPill({ active, disabled, onClick, children }: VariantPillProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={cn(
        "inline-flex items-center rounded-full px-4 py-1.5 text-[11px] tracking-[0.1em] uppercase transition-all duration-300",
        active
          ? "bg-[var(--color-text-primary)] text-[var(--color-text-inverse)] border border-[var(--color-text-primary)]"
          : "bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] border border-[var(--color-border-strong)] hover:border-[var(--color-text-primary)]",
        disabled && "cursor-default hover:border-[var(--color-border-strong)]",
      )}
    >
      {children}
    </button>
  );
}
