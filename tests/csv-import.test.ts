import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeNeon } from "./fake-neon";

const admin = { ok: true };
vi.mock("@/lib/admin-auth", () => ({ hasAdminSession: async () => admin.ok }));
vi.mock("@/lib/mercadolibre", () => ({ scheduleMlSync: () => {} }));
vi.mock("@/lib/order-flow", () => ({ notifyRestocks: async () => {} }));
const stored: string[] = [];
vi.mock("@/lib/image-store", async (original) => ({
  ...(await original<typeof import("@/lib/image-store")>()),
  storeBookImage: async () => { stored.push("x"); return `https://abc.public.blob.vercel-storage.com/books/${stored.length}.jpg`; },
}));
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: () => {} }));

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

async function setup() {
  vi.resetModules(); stored.length = 0;
  const fake = createFakeNeon();
  vi.doMock("@neondatabase/serverless", () => ({ neon: fake.neon }));
  process.env.DATABASE_URL = "postgres://fake"; delete process.env.VERCEL;
  const data = await import("@/lib/admin-data");
  const route = await import("@/app/api/admin/books/import/route");
  const call = async (csv: string, mode: "preview" | "apply", from = 0) => {
    const response = await route.POST(new Request("https://tienda.test/api/admin/books/import", { method: "POST", body: JSON.stringify({ csv, mode, from }) }));
    return { status: response.status, body: await response.json() };
  };
  return { data, call };
}

beforeEach(() => { admin.ok = true; vi.spyOn(console, "info").mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("reading the inventory CSV", () => {
  it("reads Excel files: BOM, semicolons, quotes with commas and line breaks, Mexican prices", async () => {
    const { readInventoryCsv, parsePrice } = await import("@/lib/csv-import");
    const csv = "﻿Título;Autor;Precio;Existencias;ISBN;Categoría;Autor mexicano\n" +
      '"Duelo, pérdida y ""elaboración""";Ana Pérez;$1,250.00;3;978-0-306-40615-7;Duelo y pérdida|Winnicott|Inexistente;Sí\n' +
      '"Texto con\nsalto";B;450;0;;;no\n';
    const { rows, columns } = readInventoryCsv(csv);
    expect(columns).toEqual(expect.arrayContaining(["title", "author", "price", "stock", "isbn", "category", "mexicanAuthor"]));
    expect(rows[0].fields).toMatchObject({ title: 'Duelo, pérdida y "elaboración"', author: "Ana Pérez", price: 1250, stock: 3, isbn: "9780306406157", clinicalTopics: ["Duelo y pérdida"], theoreticalOrientations: ["Winnicott"], mexicanAuthor: true });
    expect(rows[0].warnings).toEqual(["Categoría «Inexistente» no existe en la tienda; se ignora."]);
    expect(rows[1]).toMatchObject({ line: 3, fields: { title: "Texto con salto", stock: 0, mexicanAuthor: false } });
    expect([parsePrice("1.250,50"), parsePrice("$ 899"), parsePrice("abc")]).toEqual([1250.5, 899, NaN]);
  });

  it("reports bad rows by line and never invents data", async () => {
    const { readInventoryCsv } = await import("@/lib/csv-import");
    const { rows } = readInventoryCsv("titulo,precio,existencias,isbn\nUno,cien,2,\n,100,1,\nDos,100,-3,123\nUno,200,1,\n");
    expect(rows.map((row) => [row.line, row.errors])).toEqual([
      [2, ["Precio «cien» no válido."]],
      [3, ["Falta el título."]],
      [4, ["Existencias «-3» no válidas (número entero, 0 o más)."]],
      [5, ["Repite el libro de la línea 2."]],
    ]);
    expect(rows[2].warnings).toEqual(["ISBN «123» no es válido; se ignora."]);
    expect(readInventoryCsv("autor,precio\nA,1\n").error).toMatch(/titulo/);
  });

  it("turns share links into direct image links", async () => {
    const { directImageUrl } = await import("@/lib/csv-import");
    expect(directImageUrl("https://drive.google.com/file/d/1AbCdEfGhIjK_lm/view?usp=sharing")).toBe("https://drive.google.com/uc?export=download&id=1AbCdEfGhIjK_lm");
    expect(directImageUrl("https://www.dropbox.com/s/x/portada.jpg?dl=0")).toBe("https://www.dropbox.com/s/x/portada.jpg?dl=1");
  });
});

describe("importing the inventory", () => {
  const csv = "titulo,autor,editorial,precio,existencias,isbn,categoria,imagen,autor_mexicano\n" +
    "Nacemos para siempre,Silvia Bleichmar,Paidós,480,2,9780306406157,Infancia,https://fotos.example.com/a.png,no\n" +
    "La clínica en México,Autora Mexicana,Grama,350,5,,Adolescencia,,sí\n";

  it("previews without writing, then creates; running the same file again updates instead of duplicating", async () => {
    const { data, call } = await setup();
    vi.stubGlobal("fetch", async () => new Response(PNG, { status: 200, headers: { "content-type": "image/png" } }));
    const preview = await call(csv, "preview");
    expect(preview.body).toMatchObject({ total: 2, create: 2, update: 0, skip: 0 });
    expect((await data.getCatalogBooks())).toHaveLength(0);

    const applied = await call(csv, "apply");
    expect(applied.body).toMatchObject({ created: 2, updated: 0, next: null, imageWarnings: [] });
    const books = await data.getCatalogBooks();
    expect(books.map((book) => book.title).sort()).toEqual(["La clínica en México", "Nacemos para siempre"]);
    const nacemos = books.find((book) => book.isbn === "9780306406157")!;
    expect(nacemos).toMatchObject({ price: 480, stock: 2, available: true, lifeStages: ["Infancia"], mexicanAuthor: false, coverImage: "https://abc.public.blob.vercel-storage.com/books/1.jpg", coverSource: "https://fotos.example.com/a.png" });
    expect(books.find((book) => book.mexicanAuthor)?.title).toBe("La clínica en México");

    const again = await call(csv.replace(",480,2,", ",520,0,"), "apply");
    expect(again.body).toMatchObject({ created: 0, updated: 2 });
    const after = await data.getCatalogBooks();
    expect(after).toHaveLength(2);
    expect(after.find((book) => book.isbn === "9780306406157")).toMatchObject({ price: 520, stock: 0, available: false });
    expect(stored).toHaveLength(1); // la misma portada no se vuelve a descargar
  });

  it("an update only changes the columns that bring data, and nothing is deleted", async () => {
    const { data, call } = await setup();
    await data.saveBook({ slug: "demo", title: "Libro demo", author: "A", publisher: "P", description: "Texto", price: 100, year: 2020, stock: 4, available: true, isNew: false, lifeStages: ["Infancia"], clinicalTopics: [], theoreticalOrientations: [], isbn: "9780306406157" });
    const result = await call("isbn,existencias\n978-0306406157,9\n", "apply");
    expect(result.body).toMatchObject({ created: 0, updated: 1 });
    expect((await data.getCatalogBooks())[0]).toMatchObject({ title: "Libro demo", price: 100, description: "Texto", lifeStages: ["Infancia"], stock: 9 });
    expect((await call("titulo,precio\nOtro libro,100\n", "apply")).body.created).toBe(1);
    expect(await data.getCatalogBooks()).toHaveLength(2);
  });

  it("a failed cover does not stop the import, and the admin session is required", async () => {
    const { data, call } = await setup();
    vi.stubGlobal("fetch", async () => new Response("<html>login</html>", { status: 200 }));
    const result = await call("titulo,precio,imagen\nSin portada,100,https://drive.google.com/file/d/1AbCdEfGhIjK_lm/view\n", "apply");
    expect(result.body.created).toBe(1);
    expect(result.body.imageWarnings[0].reason).toMatch(/no es una imagen/);
    expect((await data.getCatalogBooks())[0].coverImage).toBeUndefined();
    admin.ok = false;
    expect((await call("titulo,precio\nX,1\n", "apply")).status).toBe(401);
  });
});

describe("downloading covers", () => {
  it("only fetches public https addresses and checks every redirect", async () => {
    const { downloadImage } = await import("@/lib/image-store");
    const requested: string[] = [];
    vi.stubGlobal("fetch", async (url: URL) => { requested.push(String(url)); return new Response(null, { status: 302, headers: { location: "https://127.0.0.1/secreto" } }); });
    for (const url of ["http://fotos.example.com/a.png", "https://localhost/a.png", "https://169.254.169.254/latest", "https://[::1]/a.png"]) expect((await downloadImage(url)).ok).toBe(false);
    expect(requested).toEqual([]);
    expect(await downloadImage("https://fotos.example.com/a.png")).toEqual({ ok: false, reason: "solo se aceptan enlaces https públicos" });
    expect(requested).toEqual(["https://fotos.example.com/a.png"]);
  });
});
