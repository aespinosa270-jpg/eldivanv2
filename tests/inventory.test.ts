import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeNeon } from "./fake-neon";
import { cleanBatchLines, movesToCsv } from "@/lib/inventory";
import { isbnCandidates } from "@/lib/isbn";

vi.setConfig({ testTimeout: 30000 });

const book = (i: number, extra: Record<string, unknown> = {}) => ({ id: `b${i}`, slug: `libro-${i}`, title: `Libro ${i}`, author: "Autora", publisher: "Amorrortu", description: "d".repeat(400), price: 100 * i, year: 2026, stock: 5, available: true, isNew: false, lifeStages: [], clinicalTopics: [], theoreticalOrientations: [], ...extra });
let n = 0; const key = () => `lote-${Date.now()}-${n++}`;

async function setup() {
  vi.resetModules();
  const fake = createFakeNeon();
  vi.doMock("@neondatabase/serverless", () => ({ neon: fake.neon }));
  process.env.DATABASE_URL = "postgres://fake"; delete process.env.VERCEL;
  const data = await import("@/lib/admin-data");
  await data.saveBook(book(1, { isbn: "978-950-518-123-0" }));
  await data.saveBook(book(2, { isbn: "950518106X" }));
  await data.saveBook(book(3, { title: "Más allá del principio de placer", stock: 1 }));
  return { data, fake };
}
const stockOf = async (data: Awaited<ReturnType<typeof setup>>["data"], id: string) => (await data.getBooksByIds([id]))[0].stock;

describe("inventory helpers", () => {
  it("matches a scanned EAN-13 against ISBN-10 and hyphenated ISBN-13 records", () => {
    expect(isbnCandidates("9789505181063")).toContain("950518106X");
    expect(isbnCandidates("978-950-518-123-0")).toEqual(["9789505181230", "950518123X"]);
    expect(isbnCandidates("12")).toEqual([]);
  });
  it("merges repeated scans and rejects bad lines", () => {
    expect(cleanBatchLines([{ bookId: "b1", quantity: 1 }, { bookId: "b1", quantity: 2 }, { bookId: "b2", quantity: 1 }])).toEqual([{ bookId: "b1", quantity: 3 }, { bookId: "b2", quantity: 1 }]);
    expect(cleanBatchLines([])).toMatch(/no tiene/);
    expect(cleanBatchLines([{ bookId: "b1", quantity: 0 }])).toMatch(/entero/);
    expect(cleanBatchLines([{ bookId: "b1", quantity: 1.5 }])).toMatch(/entero/);
  });
  it("exports CSV that Excel opens safely", () => {
    const csv = movesToCsv([{ id: "1", at: "2026-12-05T10:00:00.000Z", kind: "salida_congreso", bookId: "b1", title: '=HYPERLINK("x")', quantity: 2, stockAfter: 3, batchKey: "k", congressName: "Congreso, CDMX" }]);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain(",-2,3,");
    expect(csv).toContain('"Congreso, CDMX"');
  });
});

describe("inventory batches", () => {
  beforeEach(() => { vi.restoreAllMocks(); vi.spyOn(console, "info").mockImplementation(() => {}); });

  it("finds books by barcode and by accent-insensitive text", async () => {
    const { data } = await setup();
    expect((await data.findBooksByCode("9789505181063")).map((b) => b.id)).toEqual(["b2"]);
    expect((await data.findBooksByCode("9789505181230")).map((b) => b.id)).toEqual(["b1"]);
    expect(await data.findBooksByCode("9780000000002")).toEqual([]);
    expect((await data.searchInventoryBooks("mas alla")).map((b) => b.id)).toEqual(["b3"]);
    expect((await data.searchInventoryBooks("100%")).length).toBe(0); // LIKE wildcards are escaped
  });

  it("adds stock on entrada and records history; replaying the same key changes nothing", async () => {
    const { data } = await setup();
    const k = key();
    const first = await data.applyInventoryBatch({ key: k, kind: "entrada", actor: "Teléfono", lines: [{ bookId: "b1", quantity: 4 }, { bookId: "b2", quantity: 1 }] });
    expect(first.lines.map((l) => l.stockAfter)).toEqual([9, 6]);
    const again = await data.applyInventoryBatch({ key: k, kind: "entrada", lines: [{ bookId: "b1", quantity: 4 }] });
    expect(again.replayed).toBe(true);
    expect(await stockOf(data, "b1")).toBe(9);
    const moves = await data.listInventoryMoves();
    expect(moves).toHaveLength(2);
    expect(moves.map((m) => [m.bookId, m.quantity, m.actor])).toEqual([["b2", 1, "Teléfono"], ["b1", 4, "Teléfono"]]);
  });

  it("concurrent submissions of the same batch apply it exactly once", async () => {
    const { data } = await setup();
    const k = key();
    const results = await Promise.all(Array.from({ length: 4 }, () => data.applyInventoryBatch({ key: k, kind: "entrada", lines: [{ bookId: "b1", quantity: 2 }] })));
    expect(results.filter((r) => !r.replayed)).toHaveLength(1);
    expect(await stockOf(data, "b1")).toBe(7);
    expect(await data.listInventoryMoves()).toHaveLength(1);
  });

  it("runs a congress: take out, sell, return the rest and close", async () => {
    const { data } = await setup();
    const congress = await data.createCongress({ name: "Congreso de Otoño", startsOn: "2026-12-10", endsOn: "2026-12-12" });
    expect(congress.status).toBe("abierto");
    await data.applyInventoryBatch({ key: key(), kind: "salida_congreso", congressId: congress.id, lines: [{ bookId: "b1", quantity: 3 }, { bookId: "b2", quantity: 2 }] });
    expect(await stockOf(data, "b1")).toBe(2);
    const found = await data.findBooksByCode("9789505181230");
    expect(found[0].inCongresses).toEqual([{ id: congress.id, name: "Congreso de Otoño", outstanding: 3 }]);

    // Can't take more than the main stock, nor return more than went out. Nothing is applied.
    await expect(data.applyInventoryBatch({ key: key(), kind: "salida_congreso", congressId: congress.id, lines: [{ bookId: "b1", quantity: 1 }, { bookId: "b3", quantity: 2 }] })).rejects.toMatchObject({ lineErrors: [{ bookId: "b3" }] });
    expect(await stockOf(data, "b1")).toBe(2);
    await expect(data.applyInventoryBatch({ key: key(), kind: "regreso_congreso", congressId: congress.id, lines: [{ bookId: "b1", quantity: 4 }] })).rejects.toThrow(/Solo faltan por regresar 3/);
    await expect(data.applyInventoryBatch({ key: key(), kind: "regreso_congreso", congressId: congress.id, lines: [{ bookId: "b3", quantity: 1 }] })).rejects.toThrow(/no está pendiente/);

    // Price change after leaving doesn't change the congress value.
    const current = (await data.getBooksByIds(["b1"]))[0];
    await data.saveBook({ ...current, price: 999 });
    await data.applyInventoryBatch({ key: key(), kind: "regreso_congreso", congressId: congress.id, lines: [{ bookId: "b1", quantity: 1 }] });
    expect(await stockOf(data, "b1")).toBe(3);

    const detail = await data.getCongressDetail(congress.id);
    expect(detail).toMatchObject({ taken: 5, returned: 1, outstanding: 4, outstandingValue: 2 * 100 + 2 * 200 });
    expect(detail?.lines).toEqual([
      { bookId: "b1", title: "Libro 1", taken: 3, returned: 1, outstanding: 2, unitPrice: 100 },
      { bookId: "b2", title: "Libro 2", taken: 2, returned: 0, outstanding: 2, unitPrice: 200 },
    ]);

    const closed = await data.setCongressStatus(congress.id, "cerrado");
    expect(closed.status).toBe("cerrado");
    await expect(data.applyInventoryBatch({ key: key(), kind: "regreso_congreso", congressId: congress.id, lines: [{ bookId: "b1", quantity: 1 }] })).rejects.toThrow(/está cerrado/);
    expect((await data.listCongresses())[0]).toMatchObject({ id: congress.id, status: "cerrado", outstanding: 4 });
    expect((await data.findBooksByCode("9789505181230"))[0].inCongresses).toEqual([]); // closed congresses no longer hold copies
    expect((await data.setCongressStatus(congress.id, "abierto")).status).toBe("abierto");
    expect((await data.listInventoryMoves({ congressId: congress.id })).length).toBe(3);
  });

  it("a scan and an online sale of the last copies never oversell", async () => {
    const { data } = await setup();
    const congress = await data.createCongress({ name: "Jornadas" });
    const results = await Promise.allSettled([
      data.applyInventoryBatch({ key: key(), kind: "salida_congreso", congressId: congress.id, lines: [{ bookId: "b1", quantity: 5 }] }),
      data.adjustBookStock("b1", -3),
    ]);
    const stock = await stockOf(data, "b1");
    const tookOut = results[0].status === "fulfilled";
    // Either the batch took all 5 (and the sale floored at 0), or the sale went first and the batch was refused.
    if (tookOut) expect(stock).toBe(0); else { expect(stock).toBe(2); expect(String((results[0] as PromiseRejectedResult).reason)).toMatch(/Solo hay 2/); }
    expect(stock).toBeGreaterThanOrEqual(0);
  });

  it("concurrent returns from two phones can't return more than went out", async () => {
    const { data } = await setup();
    const congress = await data.createCongress({ name: "Coloquio" });
    await data.applyInventoryBatch({ key: key(), kind: "salida_congreso", congressId: congress.id, lines: [{ bookId: "b1", quantity: 3 }] });
    const results = await Promise.allSettled([1, 2, 3].map(() => data.applyInventoryBatch({ key: key(), kind: "regreso_congreso", congressId: congress.id, lines: [{ bookId: "b1", quantity: 2 }] })));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await stockOf(data, "b1")).toBe(4);
    expect((await data.getCongressDetail(congress.id))?.outstanding).toBe(1);
  });
});
