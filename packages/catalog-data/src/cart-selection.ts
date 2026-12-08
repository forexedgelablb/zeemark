export interface CartSelection {
  productId: string;
  quantity: number;
}

export const MAX_CART_QUANTITY_PER_PRODUCT = 10;

export function addCartSelection(
  selections: CartSelection[],
  productId: string,
): CartSelection[] {
  const normalizedId = productId.trim();
  if (!normalizedId) return selections;
  const existing = selections.find((item) => item.productId === normalizedId);
  if (!existing) return [...selections, { productId: normalizedId, quantity: 1 }];
  return selections.map((item) => item.productId === normalizedId
    ? { ...item, quantity: Math.min(item.quantity + 1, MAX_CART_QUANTITY_PER_PRODUCT) }
    : item);
}

export function setCartSelectionQuantity(
  selections: CartSelection[],
  productId: string,
  quantity: number,
): CartSelection[] {
  if (!Number.isSafeInteger(quantity) || quantity < 0) return selections;
  if (quantity === 0) return removeCartSelection(selections, productId);
  if (quantity > MAX_CART_QUANTITY_PER_PRODUCT) return selections;
  return selections.map((item) => item.productId === productId ? { ...item, quantity } : item);
}

export function removeCartSelection(
  selections: CartSelection[],
  productId: string,
): CartSelection[] {
  return selections.filter((item) => item.productId !== productId);
}

/**
 * Treats browser storage as untrusted and retains only valid, currently
 * published product selections. Price and stock are always read afresh.
 */
export function sanitizeCartSelections(
  value: unknown,
  availableProductIds: string[],
): CartSelection[] {
  if (!Array.isArray(value)) return [];
  const available = new Set(availableProductIds);
  const seen = new Set<string>();
  const result: CartSelection[] = [];

  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const candidate = entry as Record<string, unknown>;
    if (typeof candidate.productId !== "string") continue;
    const productId = candidate.productId.trim();
    if (!productId || !available.has(productId) || seen.has(productId)) continue;
    if (!Number.isSafeInteger(candidate.quantity) || typeof candidate.quantity !== "number") continue;
    if (candidate.quantity < 1 || candidate.quantity > MAX_CART_QUANTITY_PER_PRODUCT) continue;
    seen.add(productId);
    result.push({ productId, quantity: candidate.quantity });
  }

  return result;
}
