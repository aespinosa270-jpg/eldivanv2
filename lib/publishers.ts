import type { Book } from "@/lib/types";

/**
 * Editoriales del catálogo. Mercado Libre y la captura a mano escriben el mismo sello de varias formas
 * («LETRA VIVA», «Letra Viva», «Letra viva»): se agrupan por una clave sin mayúsculas ni acentos.
 */
export const publisherKey = (name: string) => name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/^(editorial|ediciones|ed\.)\s+/, "").replace(/\s+/g, " ").trim();

/**
 * Logotipos en `public/editoriales/`. Para agregar uno: copiar el archivo (SVG o PNG cuadrado, fondo
 * transparente) y añadir aquí una línea con la clave de la editorial (minúsculas, sin acentos), por ejemplo
 * `"letra viva": "/editoriales/letra-viva.svg"`. Sin logo, el círculo muestra el nombre del sello.
 */
export const PUBLISHER_LOGOS: Record<string, string> = {};

export type PublisherEntry = { key: string; name: string; count: number; logo?: string };

/** Todas las editoriales con su número de títulos; el nombre visible es la forma más usada en el catálogo. */
export function listPublishers(books: Pick<Book, "publisher">[]): PublisherEntry[] {
  const groups = new Map<string, Map<string, number>>();
  for (const book of books) {
    const name = book.publisher.trim().replace(/\s+/g, " "); const key = name && publisherKey(name);
    if (!key) continue;
    const spellings = groups.get(key) || new Map<string, number>();
    spellings.set(name, (spellings.get(name) || 0) + 1); groups.set(key, spellings);
  }
  return Array.from(groups, ([key, spellings]) => {
    const ranked = Array.from(spellings).sort((a, b) => b[1] - a[1] || tidiness(a[0]) - tidiness(b[0]) || a[0].length - b[0].length || a[0].localeCompare(b[0], "es"));
    const count = ranked.reduce((sum, [, n]) => sum + n, 0);
    return { key, name: ranked[0][0], count, ...(PUBLISHER_LOGOS[key] ? { logo: PUBLISHER_LOGOS[key] } : {}) };
  });
}
// Entre escrituras igual de frecuentes se prefiere la más limpia: sin todo en mayúsculas, con mayúscula inicial y sin «Editorial».
const tidiness = (value: string) => Number(value === value.toUpperCase() && value !== value.toLowerCase()) + Number(value[0] !== value[0].toUpperCase()) + Number(/^(editorial|ediciones|ed\.)\s/i.test(value));

/** Collage de la portada: las editoriales con más títulos (máx. `cells` círculos; el último es «Otras» si sobran). */
export function publisherCollage(books: Pick<Book, "publisher">[], cells = 16) {
  const all = listPublishers(books).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "es"));
  if (all.length <= cells) return { shown: all, others: 0 };
  const shown = all.slice(0, cells - 1);
  return { shown, others: all.length - shown.length };
}

/** Iniciales para el círculo sin logotipo («Letra Viva» → «LV», «Paidós» → «Pa»). */
export function publisherMonogram(name: string) {
  const words = name.replace(/^(editorial|ediciones)\s+/i, "").split(/[\s\-/]+/).filter((word) => /\p{L}/u.test(word) && !/^(de|del|la|las|el|los|y|e)$/i.test(word));
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  const word = words[0] || name;
  return word.slice(0, 1).toUpperCase() + word.slice(1, 2).toLowerCase();
}
