import { beforeEach, describe, expect, it, vi } from "vitest";

const saveBook = vi.fn(async (book: Record<string, unknown>) => ({ id: "1", ...book }));
vi.mock("@/lib/admin-auth", () => ({ hasAdminSession: async () => true }));
vi.mock("@/lib/admin-data", () => ({ saveBook: (book: Record<string, unknown>) => saveBook(book), deleteBook: vi.fn() }));
vi.mock("@/lib/order-flow", () => ({ notifyRestocks: vi.fn(async () => undefined) }));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), after: () => undefined }));

const base = { title: "Libro", slug: "libro", author: "A", publisher: "P", description: "d", price: 300, year: 2024, stock: 2 };
const post = async (body: Record<string, unknown>) => {
  const { POST } = await import("@/app/api/admin/books/route");
  return POST(new Request("http://localhost/api/admin/books", { method: "POST", body: JSON.stringify(body) }));
};

describe("POST /api/admin/books ficha técnica", () => {
  beforeEach(() => saveBook.mockClear());

  it("guarda páginas, ISBN e idioma cuando son válidos", async () => {
    const response = await post({ ...base, pages: "312", isbn: "978-607-123-456-7", language: "Español" });
    expect(response.status).toBe(200);
    expect(saveBook.mock.calls[0][0]).toMatchObject({ pages: 312, isbn: "978-607-123-456-7", language: "Español" });
  });

  it("los campos son opcionales", async () => {
    const response = await post(base);
    expect(response.status).toBe(200);
    const saved = saveBook.mock.calls[0][0];
    expect(saved).not.toHaveProperty("pages");
    expect(saved).not.toHaveProperty("isbn");
  });

  it("rechaza valores inválidos", async () => {
    expect((await post({ ...base, pages: "0" })).status).toBe(400);
    expect((await post({ ...base, isbn: "abc" })).status).toBe(400);
    expect((await post({ ...base, language: "x".repeat(41) })).status).toBe(400);
    expect(saveBook).not.toHaveBeenCalled();
  });
});

describe("POST /api/admin/books autor, editorial y descripción", () => {
  beforeEach(() => saveBook.mockClear());

  it("se puede guardar un libro sin autor, editorial ni descripción (vacíos o ausentes)", async () => {
    expect((await post({ ...base, author: "", publisher: " ", description: "" })).status).toBe(200);
    const { author: _a, publisher: _p, description: _d, ...bare } = base; void _a; void _p; void _d;
    expect((await post(bare)).status).toBe(200);
    expect(saveBook.mock.calls[1][0]).toMatchObject({ author: "", publisher: "", description: "" });
  });

  it("título y enlace siguen siendo obligatorios", async () => {
    expect((await post({ ...base, title: " " })).status).toBe(400);
    expect((await post({ ...base, slug: "" })).status).toBe(400);
    expect((await post({ ...base, author: 5 })).status).toBe(400);
    expect(saveBook).not.toHaveBeenCalled();
  });
});
