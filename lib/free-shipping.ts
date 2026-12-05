// Regla de envío gratis compartida por el servidor (cobro) y el navegador (barra de progreso).
// El servidor es la autoridad: el navegador solo la usa para mostrar cuánto falta.
export type FreeShippingRule = { freeEnabled: boolean; freeThreshold: number };

/** Applies to the merchandise amount after coupon discounts (shipping excluded). */
export function freeShippingStatus(rule: FreeShippingRule | undefined, merchandiseAfterDiscount: number) {
  const enabled = Boolean(rule?.freeEnabled) && Number(rule?.freeThreshold) > 0;
  const threshold = enabled ? Number(rule!.freeThreshold) : 0;
  const applies = enabled && merchandiseAfterDiscount + 0.005 >= threshold;
  const remaining = enabled ? Math.max(0, Math.round((threshold - merchandiseAfterDiscount) * 100) / 100) : 0;
  const progress = enabled ? Math.min(1, Math.max(0, merchandiseAfterDiscount / threshold)) : 0;
  return { enabled, threshold, applies, remaining, progress };
}
