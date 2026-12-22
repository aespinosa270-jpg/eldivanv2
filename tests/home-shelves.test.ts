import { describe, expect, it } from "vitest";
import { homeShelves } from "@/lib/home-shelves";
import type { Book } from "@/lib/types";

const make = (id: string, extra: Partial<Book> = {}): Book => ({
  id, slug: `libro-${id}`, title: `Libro ${id}`, author: "Autora", publisher: "Editorial", description: "", price: 400, year: 0,
  available: false, stock: 0, onDemand: true, isNew: false, coverImage: `https://example.com/${id}.webp`, lifeStages: [], clinicalTopics: [], theoreticalOrientations: [], ...extra,
});

describe("homeShelves", () => {
  it("fills the home with real catalog books when nothing is marked as new or featured", () => {
    const books = Array.from({ length: 40 }, (_, i) => make(String(i), {
      year: i < 8 ? 2025 : 0,
      theoreticalOrientations: [i % 2 ? "Lacan y orientación lacaniana" : "Freud y tradición freudiana"],
      lifeStages: i % 5 === 0 ? ["Infancia"] : [],
    }));
    const { news, selection, currents, hero, orderable } = homeShelves(books);
    expect(news.title).toBe("Publicaciones recientes");
    expect(news.books).toHaveLength(8);
    expect(selection.books.length).toBeGreaterThanOrEqual(5);
    expect(currents.map((shelf) => shelf.title)).toEqual(["Freud y tradición freudiana", "Lacan y orientación lacaniana"]);
    expect(hero).toHaveLength(3);
    expect(orderable).toBe(40);
    // Ningún libro se repite entre anaqueles.
    const ids = [news, selection, ...currents].flatMap((shelf) => shelf.books.map((book) => book.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("uses the owner's marks when there are enough", () => {
    const books = Array.from({ length: 12 }, (_, i) => make(String(i), { isNew: i < 6, featured: i >= 6 }));
    const { news, selection } = homeShelves(books);
    expect(news.title).toBe("Novedades");
    expect(news.books.map((book) => book.id)).toEqual(expect.arrayContaining(["0", "1", "2", "3", "4", "5"]));
    expect(selection.books.every((book) => book.featured)).toBe(true);
  });

  it("puts books with a cover before typographic ones", () => {
    const books = [make("a", { coverImage: undefined, year: 2026 }), make("b", { year: 2026 })];
    expect(homeShelves(books).news.books.map((book) => book.id)).toEqual(["b", "a"]);
  });
});
