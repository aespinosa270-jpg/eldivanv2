"use server";

import { getCatalogBooks } from "@/lib/admin-data";
import { flatRate, skydropxConfigured } from "@/lib/shipping";

export type CartBook = { id: string; slug: string; title: string; author: string; price: number; stock: number; coverImage?: string };
export type CartSummaryData = { books: CartBook[]; shipping: { mode: "flat"; price: number } | { mode: "quote"; from?: number } };

/**
 * Datos públicos de catálogo para mostrar el carrito lateral (título, precio y existencias).
 * Solo lectura: el precio que se cobra se vuelve a calcular en /api/checkout.
 */
export async function loadCartSummary(ids: unknown): Promise<CartSummaryData> {
  const wanted = new Set(Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string").slice(0, 50) : []);
  const books = (await getCatalogBooks())
    .filter((book) => wanted.has(book.id))
    .map(({ id, slug, title, author, price, stock, coverImage }) => ({ id, slug, title, author, price, stock, ...(coverImage ? { coverImage } : {}) }));
  return { books, shipping: skydropxConfigured() ? { mode: "quote" } : { mode: "flat", price: flatRate().price } };
}
