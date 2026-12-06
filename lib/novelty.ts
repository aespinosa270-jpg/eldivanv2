// Novedades automáticas: un libro dado de alta en el admin entra solo a «Novedades» y sale a los 30 días.
// La dueña puede quitarle la marca antes, o volver a marcar uno viejo (cuenta otros 30 días).
// Los libros importados de Mercado Libre no entran solos: importar 1,000 títulos no son 1,000 novedades.
import type { Book } from "@/lib/types";

export const NOVELTY_DAYS = 30;
const DAY = 86_400_000;

/** ¿Se muestra hoy como novedad? Los libros marcados antes de este cambio (sin fecha de vencimiento) siguen como estaban. */
export function isNovelty(book: Pick<Book, "isNew" | "newUntil">, now = Date.now()) {
  return Boolean(book.isNew) && (!book.newUntil || new Date(book.newUntil).getTime() > now);
}

/** Fecha hasta la que dura la marca al guardar: nueva si se acaba de marcar, la misma si ya estaba vigente. */
export function noveltyUntil(next: Pick<Book, "isNew">, previous: Pick<Book, "isNew" | "newUntil"> | undefined, now = Date.now()) {
  if (!next.isNew) return undefined;
  if (previous && isNovelty(previous, now)) return previous.newUntil;
  return new Date(now + NOVELTY_DAYS * DAY).toISOString();
}

/** Orden de las novedades: lo último que se dio de alta primero. */
export const byNewest = (a: Pick<Book, "createdAt" | "newUntil" | "year">, b: Pick<Book, "createdAt" | "newUntil" | "year">) =>
  (b.createdAt || b.newUntil || "").localeCompare(a.createdAt || a.newUntil || "") || b.year - a.year;
