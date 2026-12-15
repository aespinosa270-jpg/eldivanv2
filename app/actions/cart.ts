"use server";

import { getBooksByIds, getSiteSettings } from "@/lib/admin-data";
import type { FreeShippingRule } from "@/lib/free-shipping";
import { flatRate, skydropxConfigured } from "@/lib/shipping";

export type CartBook = { id: string; slug: string; title: string; author: string; price: number; stock: number; onDemand?: boolean; coverImage?: string };
export type CartSummaryData = { books: CartBook[]; shipping: { mode: "flat"; price: number } | { mode: "quote"; from?: number }; freeShipping: FreeShippingRule };

/**
 * Datos públicos de catálogo para mostrar el carrito lateral (título, precio y existencias) y la regla de envío gratis.
 * Solo lectura: lo que se cobra se vuelve a calcular en /api/checkout.
 */
export async function loadCartSummary(ids: unknown): Promise<CartSummaryData> {
  const wanted = Array.isArray(ids) ? [...new Set(ids.filter((id): id is string => typeof id === "string").slice(0, 50))] : [];
  const [found, settings] = await Promise.all([getBooksByIds(wanted), getSiteSettings()]);
  const books = found.map(({ id, slug, title, author, price, stock, onDemand, coverImage }) => ({ id, slug, title, author, price, stock, ...(onDemand ? { onDemand: true } : {}), ...(coverImage ? { coverImage } : {}) }));
  const rule = settings.shipping || { freeEnabled: false, freeThreshold: 500 };
  return { books, shipping: skydropxConfigured() ? { mode: "quote" } : { mode: "flat", price: flatRate().price }, freeShipping: { freeEnabled: rule.freeEnabled, freeThreshold: rule.freeThreshold } };
}
