export interface ProductPresaleRule {
  id: string;
  product_id: string;
  title?: string | null;
  discount_percent: number;
  starts_at: string;
  ends_at: string;
  max_units: number | null;
  units_reserved: number;
  units_sold: number;
  is_active: boolean;
}

/**
 * Calcula el precio final en centavos aplicando el porcentaje de rebaja.
 * Coincide exactamente con round(price_cents * (100 - discount_percent) / 100.0) en PostgreSQL.
 */
export function calculateDiscountedPriceCents(
  regularPriceCents: number,
  discountPercent: number,
): number {
  if (!Number.isFinite(regularPriceCents) || regularPriceCents <= 0) return 0;
  const clampedDiscount = Math.min(Math.max(Math.round(discountPercent), 0), 95);
  return Math.max(
    0,
    Math.round((regularPriceCents * (100 - clampedDiscount)) / 100),
  );
}

export function getRemainingPresaleUnits(
  presale: Pick<ProductPresaleRule, "max_units" | "units_reserved" | "units_sold">,
): number | null {
  if (presale.max_units === null || presale.max_units === undefined) {
    return null;
  }
  return Math.max(
    0,
    presale.max_units - presale.units_reserved - presale.units_sold,
  );
}

export function isProductPresaleActive(
  presale: ProductPresaleRule,
  nowMs: number = Date.now(),
): boolean {
  if (!presale.is_active) return false;
  const startMs = Date.parse(presale.starts_at);
  const endMs = Date.parse(presale.ends_at);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return false;
  if (nowMs < startMs || nowMs > endMs) return false;
  const remaining = getRemainingPresaleUnits(presale);
  if (remaining !== null && remaining <= 0) return false;
  return true;
}

/**
 * Selecciona la mejor preventa activa para un producto (mayor descuento).
 */
export function pickBestActivePresale<T extends ProductPresaleRule>(
  presales: T[],
  productId: string,
  nowMs: number = Date.now(),
): T | null {
  const candidates = presales
    .filter((p) => p.product_id === productId && isProductPresaleActive(p, nowMs))
    .sort((a, b) => b.discount_percent - a.discount_percent);
  return candidates[0] ?? null;
}
