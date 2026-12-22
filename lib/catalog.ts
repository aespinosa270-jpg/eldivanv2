import { availabilityRank, canOrder } from "@/lib/format";
import type { Book } from "@/lib/types";
import { byNewest } from "@/lib/novelty";
import type { CatalogParams } from "@/lib/catalog-links";
import { listPublishers, publisherKey } from "@/lib/publishers";

export const PAGE_SIZE = 24;

export const SORT_OPTIONS = [
  { value: "relevancia", label: "Relevancia" },
  { value: "novedades", label: "Novedades" },
  { value: "precio-asc", label: "Precio: menor a mayor" },
  { value: "precio-desc", label: "Precio: mayor a menor" },
  { value: "titulo", label: "Título (A–Z)" },
] as const;
export type SortValue = (typeof SORT_OPTIONS)[number]["value"];

export const PRICE_RANGES = [
  { label: "Hasta $300", min: "", max: "300" },
  { label: "$300 a $500", min: "300", max: "500" },
  { label: "$500 a $800", min: "500", max: "800" },
  { label: "Más de $800", min: "800", max: "" },
] as const;

/** Minúsculas y sin acentos, para que "psicoanalisis" encuentre "Psicoanálisis". */
export function normalizeText(text: string) {
  return text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)?.slice(0, 200) ?? "";

/** Convierte los searchParams de la página en parámetros de catálogo saneados. */
export function readCatalogParams(raw: Record<string, string | string[] | undefined>): CatalogParams {
  const params: CatalogParams = {};
  for (const key of ["q", "autor", "editorial", "etapa", "tema", "corriente", "orden"] as const) {
    const value = first(raw[key]).trim();
    if (value) params[key] = value;
  }
  for (const key of ["min", "max"] as const) {
    const value = first(raw[key]);
    if (/^\d{1,6}$/.test(value)) params[key] = value;
  }
  if (first(raw.disponible) === "1") params.disponible = "1";
  if (first(raw.novedades) === "1") params.novedades = "1";
  if (first(raw.mexicanos) === "1") params.mexicanos = "1";
  const page = first(raw.pagina);
  if (/^\d{1,3}$/.test(page) && Number(page) > 1) params.pagina = page;
  if (params.orden && !SORT_OPTIONS.some((option) => option.value === params.orden)) delete params.orden;
  return params;
}

function score(book: Book, terms: string[]) {
  const title = normalizeText(book.title);
  const author = normalizeText(book.author);
  return terms.reduce((sum, term) => sum + (title.includes(term) ? 3 : 0) + (author.includes(term) ? 2 : 0), 0);
}

/** Filtra, ordena y pagina el catálogo. "Cargar más" muestra las primeras `pagina × PAGE_SIZE` piezas. */
export function queryCatalog(books: Book[], params: CatalogParams) {
  const terms = params.q ? normalizeText(params.q).split(/\s+/).filter(Boolean) : [];
  const min = params.min ? Number(params.min) : undefined;
  const max = params.max ? Number(params.max) : undefined;

  const matches = books.filter((book) => {
    if (terms.length) {
      const haystack = normalizeText([book.title, book.author, book.publisher, book.description, ...book.lifeStages, ...book.clinicalTopics, ...book.theoreticalOrientations].join(" "));
      if (!terms.every((term) => haystack.includes(term))) return false;
    }
    if (params.autor && book.author !== params.autor) return false;
    // La misma editorial escrita distinto («LETRA VIVA» / «Letra Viva») cuenta como una sola.
    if (params.editorial && publisherKey(book.publisher) !== publisherKey(params.editorial)) return false;
    if (params.etapa && !book.lifeStages.includes(params.etapa as never)) return false;
    if (params.tema && !book.clinicalTopics.includes(params.tema as never)) return false;
    if (params.corriente && !book.theoreticalOrientations.includes(params.corriente as never)) return false;
    if (min !== undefined && book.price < min) return false;
    if (max !== undefined && book.price > max) return false;
    if (params.disponible && !canOrder(book)) return false; // «Disponibles» incluye «Bajo pedido»
    if (params.novedades && !book.isNew) return false;
    if (params.mexicanos && !book.mexicanAuthor) return false;
    return true;
  });

  const sort: SortValue = (params.orden as SortValue) || "relevancia";
  const byTitle = (a: Book, b: Book) => a.title.localeCompare(b.title, "es");
  const sorted = [...matches].sort((a, b) => {
    switch (sort) {
      case "precio-asc": return a.price - b.price || byTitle(a, b);
      case "precio-desc": return b.price - a.price || byTitle(a, b);
      case "titulo": return byTitle(a, b);
      case "novedades": return Number(b.isNew) - Number(a.isNew) || byNewest(a, b) || byTitle(a, b);
      default:
        // Relevancia: coincidencias en título/autor, luego disponibles, destacados, novedades y con portada.
        return (terms.length ? score(b, terms) - score(a, terms) : 0)
          || availabilityRank(b) - availabilityRank(a)
          || Number(Boolean(b.featured)) - Number(Boolean(a.featured))
          || Number(b.isNew) - Number(a.isNew)
          || Number(Boolean(b.coverImage)) - Number(Boolean(a.coverImage))
          || byTitle(a, b);
    }
  });

  const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const page = Math.min(Number(params.pagina || 1), pageCount);
  return { items: sorted.slice(0, page * PAGE_SIZE), total: sorted.length, page, pageCount, hasMore: page < pageCount };
}

/** Opciones de los filtros de autor y editorial a partir del catálogo real. */
export function catalogFacets(books: Book[]) {
  const unique = (values: string[]) => Array.from(new Set(values.filter(Boolean))).sort((a, b) => a.localeCompare(b, "es"));
  return { authors: unique(books.map((book) => book.author)), publishers: listPublishers(books).map((entry) => entry.name).sort((a, b) => a.localeCompare(b, "es")) };
}

/** Libros relacionados: comparten corriente, tema o etapa; primero los de más coincidencias y disponibles. */
export function relatedBooks(book: Book, books: Book[], limit = 4) {
  const tags = new Set<string>([...book.theoreticalOrientations, ...book.clinicalTopics, ...book.lifeStages]);
  return books
    .filter((other) => other.id !== book.id)
    .map((other) => ({ other, shared: [...other.theoreticalOrientations, ...other.clinicalTopics, ...other.lifeStages].filter((tag) => tags.has(tag)).length + (book.author && other.author === book.author ? 2 : 0) }))
    .filter(({ shared }) => shared > 0)
    .sort((a, b) => b.shared - a.shared || availabilityRank(b.other) - availabilityRank(a.other) || a.other.title.localeCompare(b.other.title, "es"))
    .slice(0, limit)
    .map(({ other }) => other);
}
