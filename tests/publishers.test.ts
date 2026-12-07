import { describe, expect, it } from "vitest";
import { queryCatalog, catalogFacets } from "@/lib/catalog";
import { listPublishers, publisherCollage, publisherMonogram } from "@/lib/publishers";
import type { Book } from "@/lib/types";

const book = (id: string, publisher: string) => ({ id, slug: id, title: id, author: "A", publisher, description: "", price: 100, year: 2020, stock: 1, available: true, isNew: false, lifeStages: [], clinicalTopics: [], theoreticalOrientations: [] }) as Book;

describe("publishers", () => {
  it("groups the same publisher written differently and keeps the most used, non-shouting spelling", () => {
    const books = [book("1", "LETRA VIVA"), book("2", "Letra Viva"), book("3", "Editorial Letra Viva"), book("4", "Paidós"), book("5", "paidos"), book("6", "")];
    const list = listPublishers(books);
    expect(list.map((p) => [p.name, p.count]).sort()).toEqual([["Letra Viva", 3], ["Paidós", 2]]);
    expect(catalogFacets(books).publishers).toEqual(["Letra Viva", "Paidós"]);
    expect(queryCatalog(books, { editorial: "Letra Viva" }).total).toBe(3);
  });

  it("fills a 4×4 collage with the largest publishers and an «Otras» cell only when there are more", () => {
    const many = Array.from({ length: 20 }, (_, i) => Array.from({ length: 20 - i }, (_, j) => book(`${i}-${j}`, `Sello ${String.fromCharCode(65 + i)}`))).flat();
    const { shown, others } = publisherCollage(many);
    expect(shown).toHaveLength(15);
    expect(shown[0]).toMatchObject({ name: "Sello A", count: 20 });
    expect(others).toBe(5);
    expect(publisherCollage(many.filter((b) => b.publisher < "Sello H"))).toMatchObject({ others: 0 });
  });

  it("makes monograms from the meaningful words", () => {
    expect(publisherMonogram("Letra Viva")).toBe("LV");
    expect(publisherMonogram("Paidós")).toBe("Pa");
    expect(publisherMonogram("Fondo de Cultura Económica")).toBe("FC");
    expect(publisherMonogram("Editorial Grama")).toBe("Gr");
  });
});
