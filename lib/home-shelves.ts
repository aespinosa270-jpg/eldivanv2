// Anaqueles de la portada. El inicio nunca debe quedarse con dos o tres libros: si la dueña aún no marcó
// novedades ni destacados, cada anaquel se completa con libros reales del catálogo (con portada primero).
import { theoreticalOrientations } from "@/data/catalog-taxonomy";
import { availabilityRank } from "@/lib/format";
import { byNewest } from "@/lib/novelty";
import type { Book } from "@/lib/types";

export const SHELF_SIZE = 12;
/** Con menos de estos libros marcados, el anaquel se completa con el catálogo. */
const MIN_MARKED = 5;

/** Con portada antes que sin ella, luego lo que se puede pedir hoy. */
const showcaseRank = (a: Book, b: Book) => Number(Boolean(b.coverImage)) - Number(Boolean(a.coverImage)) || availabilityRank(b) - availabilityRank(a);
const byTitle = (a: Book, b: Book) => a.title.localeCompare(b.title, "es");

/** Completa `marked` hasta `size` con `pool`, sin repetir ni mezclar libros ya mostrados en otro anaquel. */
function fill(marked: Book[], pool: Book[], used: Set<string>, size = SHELF_SIZE) {
  const out: Book[] = [];
  for (const book of [...marked, ...pool]) {
    if (out.length >= size) break;
    if (used.has(book.id) || out.some((other) => other.id === book.id)) continue;
    out.push(book);
  }
  out.forEach((book) => used.add(book.id));
  return out;
}

/** Reparte por corriente teórica para que una selección automática no sea solo de un autor. */
function interleaveByOrientation(books: Book[]) {
  const groups = theoreticalOrientations.map((name) => books.filter((book) => book.theoreticalOrientations[0] === name));
  const out: Book[] = [];
  for (let round = 0; groups.some((group) => group[round]); round++) groups.forEach((group) => group[round] && out.push(group[round]));
  return out;
}

export type HomeShelf = { id: string; title: string; description: string; books: Book[]; params: Record<string, string> };

export function homeShelves(books: Book[]) {
  const shown = books.filter((book) => book.coverImage || availabilityRank(book) > 0);
  const ranked = [...shown].sort((a, b) => showcaseRank(a, b) || byTitle(a, b));
  const used = new Set<string>();

  // Novedades: las marcadas; si no hay suficientes, lo publicado más recientemente.
  const marked = ranked.filter((book) => book.isNew).sort((a, b) => availabilityRank(b) - availabilityRank(a) || byNewest(a, b));
  const recent = ranked.filter((book) => book.year > 0).sort((a, b) => b.year - a.year || showcaseRank(a, b) || byTitle(a, b));
  const novelties = marked.length >= MIN_MARKED;
  const news: HomeShelf = novelties
    ? { id: "novedades", title: "Novedades", description: "Lo más reciente en nuestros libreros.", books: fill(marked, [], used), params: { novedades: "1", orden: "novedades" } }
    : { id: "novedades", title: "Publicaciones recientes", description: "Títulos editados en los últimos años.", books: fill(marked, recent, used), params: { orden: "novedades" } };

  // Selección: los destacados; si faltan, una muestra variada por corriente teórica.
  const featured = ranked.filter((book) => book.featured);
  const tagged = interleaveByOrientation(ranked.filter((book) => book.coverImage && book.theoreticalOrientations.length));
  const selection: HomeShelf = {
    id: "seleccion",
    title: "Selección El Diván",
    description: featured.length >= MIN_MARKED ? "Lecturas que recomendamos para empezar." : "Un recorrido por las distintas corrientes del psicoanálisis.",
    books: fill(featured, tagged, used),
    params: {},
  };

  // Un anaquel por cada una de las dos corrientes con más títulos.
  const top = theoreticalOrientations
    .map((name) => ({ name, books: ranked.filter((book) => book.theoreticalOrientations.includes(name)) }))
    .filter((entry) => entry.books.length >= MIN_MARKED)
    .sort((a, b) => b.books.length - a.books.length)
    .slice(0, 2);
  const currents: HomeShelf[] = top.map(({ name, books: list }, index) => ({ id: `corriente-${index + 1}`, title: name, description: `${list.length} títulos en el catálogo.`, books: fill(list, [], used), params: { corriente: name } }));

  const childhood = ["Bebés y primera infancia", "Infancia", "Adolescencia"];
  const kids: HomeShelf = { id: "infancia", title: "Infancia y adolescencia", description: "Clínica, desarrollo, vínculos y problemáticas actuales.", books: fill(ranked.filter((book) => book.lifeStages.some((stage) => childhood.includes(stage))), [], used), params: { etapa: "Infancia" } };

  // Portadas del encabezado: tres libros con imagen, de preferencia destacados o nuevos.
  const hero = [...featured, ...marked, ...ranked].filter((book, index, all) => book.coverImage && all.findIndex((other) => other.id === book.id) === index).slice(0, 3);

  return { hero, news, selection, currents, kids, orderable: books.filter((book) => availabilityRank(book) > 0).length };
}
