import { describe, expect, it } from "vitest";
import { catalogHref } from "@/lib/catalog-links";
import { PAGE_SIZE, catalogFacets, queryCatalog, readCatalogParams, relatedBooks } from "@/lib/catalog";
import { formatMXN, stockLevel } from "@/lib/format";
import type { Book } from "@/lib/types";

const make = (id: string, extra: Partial<Book> = {}): Book => ({
  id, slug: `libro-${id}`, title: `Libro ${id}`, author: "Autora", publisher: "Editorial", description: "", price: 400, year: 2024,
  available: true, stock: 5, isNew: false, lifeStages: [], clinicalTopics: [], theoreticalOrientations: [], ...extra,
});

const books: Book[] = [
  make("a", { title: "Realidad y juego", author: "D. W. Winnicott", price: 430, theoreticalOrientations: ["Winnicott"], year: 2021 }),
  make("b", { title: "Psicoanálisis de la adolescencia", author: "Ana", price: 520, isNew: true, year: 2026, lifeStages: ["Adolescencia"] }),
  make("c", { title: "Escritos", author: "Jacques Lacan", price: 900, stock: 0, available: false, theoreticalOrientations: ["Lacan y orientación lacaniana"] }),
  make("d", { title: "Duelo y melancolía", author: "Sigmund Freud", price: 250, featured: true, clinicalTopics: ["Duelo y pérdida"], theoreticalOrientations: ["Freud y tradición freudiana"] }),
];

describe("readCatalogParams", () => {
  it("keeps only valid values", () => {
    expect(readCatalogParams({ q: "  freud ", min: "abc", max: "500", disponible: "1", novedades: "0", orden: "inventado", pagina: "1" }))
      .toEqual({ q: "freud", max: "500", disponible: "1" });
    expect(readCatalogParams({ pagina: "3", orden: "titulo", tema: ["Trauma", "otro"] })).toEqual({ pagina: "3", orden: "titulo", tema: "Trauma" });
  });
});

describe("queryCatalog", () => {
  it("searches without accents and across fields", () => {
    expect(queryCatalog(books, { q: "psicoanalisis" }).items.map((b) => b.id)).toEqual(["b"]);
    expect(queryCatalog(books, { q: "lacan escritos" }).items.map((b) => b.id)).toEqual(["c"]);
  });

  it("filters by taxonomy, author, price and availability", () => {
    expect(queryCatalog(books, { corriente: "Winnicott" }).items.map((b) => b.id)).toEqual(["a"]);
    expect(queryCatalog(books, { autor: "Sigmund Freud" }).total).toBe(1);
    expect(queryCatalog(books, { min: "300", max: "600" }).items.map((b) => b.id).sort()).toEqual(["a", "b"]);
    expect(queryCatalog(books, { disponible: "1" }).items.some((b) => b.id === "c")).toBe(false);
    expect(queryCatalog(books, { novedades: "1" }).items.map((b) => b.id)).toEqual(["b"]);
  });

  it("sorts", () => {
    expect(queryCatalog(books, { orden: "precio-asc" }).items.map((b) => b.id)).toEqual(["d", "a", "b", "c"]);
    expect(queryCatalog(books, { orden: "precio-desc" }).items[0].id).toBe("c");
    expect(queryCatalog(books, { orden: "titulo" }).items.map((b) => b.title)[0]).toBe("Duelo y melancolía");
    expect(queryCatalog(books, { orden: "novedades" }).items[0].id).toBe("b");
    // Relevancia por defecto: los agotados van al final.
    expect(queryCatalog(books, {}).items.at(-1)?.id).toBe("c");
  });

  it("paginates cumulatively for 'cargar más'", () => {
    const many = Array.from({ length: PAGE_SIZE * 2 + 3 }, (_, i) => make(String(i)));
    const first = queryCatalog(many, {});
    expect(first.items).toHaveLength(PAGE_SIZE);
    expect(first.hasMore).toBe(true);
    const last = queryCatalog(many, { pagina: "9" });
    expect(last.page).toBe(3);
    expect(last.items).toHaveLength(many.length);
    expect(last.hasMore).toBe(false);
  });
});

describe("helpers", () => {
  it("builds shareable catalog URLs", () => {
    expect(catalogHref({})).toBe("/catalogo");
    expect(catalogHref({ tema: "Duelo y pérdida", disponible: "1" })).toBe("/catalogo?tema=Duelo+y+p%C3%A9rdida&disponible=1");
  });

  it("lists facets and related books", () => {
    expect(catalogFacets(books).authors).toEqual(["Ana", "D. W. Winnicott", "Jacques Lacan", "Sigmund Freud"]);
    const related = relatedBooks(books[3], [...books, make("e", { clinicalTopics: ["Duelo y pérdida"] })]);
    expect(related.map((b) => b.id)).toEqual(["e"]);
  });

  it("formats prices and stock", () => {
    expect(formatMXN(1234)).toBe("$1,234.00 MXN");
    expect(formatMXN(99.5)).toBe("$99.50 MXN");
    expect([stockLevel(0), stockLevel(2), stockLevel(10)]).toEqual(["out", "low", "available"]);
  });
});
