// Regla de precio de la tienda frente a Mercado Libre. Compartida por el servidor y el panel (sin dependencias de servidor).
//
// El precio de Mercado Libre NUNCA se modifica desde aquí: la publicación sigue administrándose en ML.
// La tienda puede, si la dueña lo activa, vender con un porcentaje menos que ML. Viene apagada
// hasta confirmar que la política de Mercado Libre lo permite (decisión pendiente).

export type MlPricingRule = { enabled: boolean; discountPct: number };
export const defaultMlPricing: MlPricingRule = { enabled: false, discountPct: 0 };
export const MAX_ML_DISCOUNT_PCT = 50;

/**
 * Regla por libro:
 * - undefined → usa la regla general;
 * - null      → precio manual (la regla nunca lo toca);
 * - número    → ese porcentaje para este libro (0 = mismo precio que ML).
 */
export type BookPriceRule = number | null | undefined;

export const validDiscount = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= MAX_ML_DISCOUNT_PCT;

/** Precio que tendría el libro en la tienda, o undefined si la regla no aplica (apagada, manual o sin precio de ML). Redondea al peso. */
export function sitePriceFromMl(mlPrice: number | undefined, rule: MlPricingRule, bookRule: BookPriceRule): number | undefined {
  if (!rule.enabled || bookRule === null || !(typeof mlPrice === "number" && mlPrice > 0)) return undefined;
  const pct = bookRule === undefined ? rule.discountPct : bookRule;
  if (!validDiscount(pct)) return undefined;
  return Math.max(1, Math.round(mlPrice * (1 - pct / 100)));
}

export function describeBookRule(rule: MlPricingRule, bookRule: BookPriceRule) {
  if (bookRule === null) return "Manual";
  if (bookRule === undefined) return rule.enabled ? `General (−${rule.discountPct}%)` : "General (apagada)";
  return bookRule === 0 ? "Igual que ML" : `−${bookRule}% (este libro)`;
}
