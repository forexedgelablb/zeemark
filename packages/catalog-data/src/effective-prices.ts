export interface EffectivePriceCandidate {
  product_id: string;
  effective_from: string;
}

/**
 * Selects the newest price rule that is already effective for each product.
 * Future-dated rules are ignored so scheduled prices cannot appear early.
 * Invalid effective timestamps are ignored rather than displayed to customers.
 */
export function selectEffectiveProductPrices<T extends EffectivePriceCandidate>(
  prices: T[],
  now: Date = new Date(),
): Map<string, T> {
  const nowMs = now.getTime();
  if (!Number.isFinite(nowMs)) {
    throw new Error("Current time must be valid");
  }

  const selected = new Map<string, { price: T; effectiveAt: number }>();

  for (const price of prices) {
    const effectiveAt = Date.parse(price.effective_from);
    if (!Number.isFinite(effectiveAt) || effectiveAt > nowMs) continue;

    const current = selected.get(price.product_id);
    if (!current || effectiveAt > current.effectiveAt) {
      selected.set(price.product_id, { price, effectiveAt });
    }
  }

  return new Map(
    Array.from(selected, ([productId, entry]) => [productId, entry.price]),
  );
}
