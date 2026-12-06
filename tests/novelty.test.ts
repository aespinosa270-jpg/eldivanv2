import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeNeon } from "./fake-neon";
import type { Book } from "@/lib/types";

const baseBook = (over: Partial<Book> = {}): Omit<Book, "id"> => ({ slug: "l", title: "Libro", author: "A", publisher: "P", description: "d", price: 100, year: 2020, stock: 5, available: true, isNew: true, lifeStages: [], clinicalTopics: [], theoreticalOrientations: [], ...over });

async function setup() {
  vi.resetModules();
  const fake = createFakeNeon();
  vi.doMock("@neondatabase/serverless", () => ({ neon: fake.neon }));
  process.env.DATABASE_URL = "postgres://fake"; delete process.env.VERCEL;
  return import("@/lib/admin-data");
}

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-01T12:00:00Z")); });
afterEach(() => { vi.useRealTimers(); });

describe("automatic new arrivals", () => {
  it("a book added from the admin is a novelty for 30 days, then leaves on its own", async () => {
    const data = await setup();
    const book = await data.saveBook(baseBook());
    expect(book).toMatchObject({ isNew: true, newUntil: "2026-12-31T12:00:00.000Z", createdAt: "2026-12-01T12:00:00.000Z" });
    expect((await data.getCatalogBooks())[0].isNew).toBe(true);
    vi.setSystemTime(new Date("2027-01-01T12:00:00Z"));
    expect((await data.getCatalogBooks())[0].isNew).toBe(false);
  });

  it("editing keeps the date; unticking removes it; ticking an old book again gives 30 more days", async () => {
    const data = await setup();
    const book = await data.saveBook(baseBook());
    vi.setSystemTime(new Date("2026-12-10T12:00:00Z"));
    const edited = await data.saveBook({ ...baseBook({ price: 150 }), id: book.id });
    expect(edited.newUntil).toBe("2026-12-31T12:00:00.000Z");
    expect(edited.createdAt).toBe("2026-12-01T12:00:00.000Z");
    const off = await data.saveBook({ ...baseBook({ isNew: false }), id: book.id });
    expect(off.newUntil).toBeUndefined();
    vi.setSystemTime(new Date("2027-03-01T12:00:00Z"));
    const again = await data.saveBook({ ...baseBook(), id: book.id });
    expect(again.newUntil).toBe("2027-03-31T12:00:00.000Z");
  });

  it("books imported from Mercado Libre do not flood the new arrivals", async () => {
    const data = await setup();
    await data.importMlBooks([{ mlItemId: "MLM1", mlPrice: 300, title: "Importado", author: "", publisher: "", description: "", year: 0, stock: 2, isNew: true, lifeStages: [], clinicalTopics: [], theoreticalOrientations: [] }]);
    expect((await data.getCatalogBooks())[0]).toMatchObject({ isNew: false, createdAt: "2026-12-01T12:00:00.000Z" });
  });

  it("books marked before this change (no end date) keep their mark", async () => {
    const { isNovelty, byNewest } = await import("@/lib/novelty");
    expect(isNovelty({ isNew: true })).toBe(true);
    expect(isNovelty({ isNew: true, newUntil: "2026-11-01T00:00:00Z" })).toBe(false);
    const sorted = [{ createdAt: "2026-11-01", year: 2020 }, { createdAt: "2026-11-20", year: 2019 }].sort(byNewest);
    expect(sorted[0].createdAt).toBe("2026-11-20");
  });
});
