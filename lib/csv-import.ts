/**
 * Importación del inventario desde CSV (Excel → «Guardar como» → CSV UTF-8). Solo lee y valida: no escribe nada.
 * Formato documentado en docs/inventario-csv.md y en public/plantilla-inventario.csv.
 */
import { clinicalTopics, lifeStages, theoreticalOrientations } from "@/data/catalog-taxonomy";
import { normalizeIsbn } from "@/lib/isbn";
import type { Book, ClinicalTopic, LifeStage, TheoreticalOrientation } from "@/lib/types";

export const CSV_LIMITS = { bytes: 3 * 1024 * 1024, rows: 5000 };

export type ImportFields = {
  title?: string; author?: string; publisher?: string; price?: number; stock?: number; isbn?: string;
  lifeStages?: LifeStage[]; clinicalTopics?: ClinicalTopic[]; theoreticalOrientations?: TheoreticalOrientation[];
  imageUrl?: string; mexicanAuthor?: boolean; description?: string; year?: number; pages?: number; language?: string;
};
export type ImportRow = { line: number; fields: ImportFields; errors: string[]; warnings: string[] };
export type PlannedRow = ImportRow & { action: "crear" | "actualizar" | "omitir"; bookId?: string; bookTitle?: string; coverSource?: string };

const fold = (value: string) => value.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** Encabezados aceptados (sin importar mayúsculas, acentos, espacios o guiones bajos). */
const COLUMNS: Record<keyof ImportFields | "category", string[]> = {
  title: ["titulo", "title", "nombre del libro"],
  author: ["autor", "autores", "autor es", "author"],
  publisher: ["editorial", "sello", "publisher"],
  price: ["precio", "price", "precio mxn"],
  stock: ["existencias", "stock", "cantidad", "inventario"],
  isbn: ["isbn", "codigo de barras", "ean"],
  category: ["categoria", "categorias", "category"],
  imageUrl: ["imagen", "portada", "image", "foto", "url imagen"],
  mexicanAuthor: ["autor mexicano", "valores mexicanos", "mexicano"],
  description: ["descripcion", "sinopsis", "description"],
  year: ["ano", "anio", "year", "ano de publicacion"],
  pages: ["paginas", "pages", "numero de paginas"],
  language: ["idioma", "language"],
  lifeStages: [], clinicalTopics: [], theoreticalOrientations: [],
};

/** Lee un CSV con comillas (RFC 4180). Detecta coma, punto y coma (Excel en español) o tabulador. */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^﻿/, "");
  const firstLine = source.slice(0, source.search(/\r?\n|$/));
  const delimiter = [";", "\t", ","].map((d) => [d, firstLine.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = []; let row: string[] = []; let cell = ""; let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { cell += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell === "") quoted = true;
    else if (char === delimiter) { row.push(cell); cell = ""; }
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[i + 1] === "\n") i += 1;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += char;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((value) => value.trim() !== ""));
}

const TRUE = new Set(["si", "s", "x", "1", "true", "verdadero", "yes"]);
const FALSE = new Set(["no", "n", "0", "false", "falso"]);
/** «$1,250.00», «1250», «1.250,50» → número. */
export function parsePrice(raw: string) {
  let value = raw.replace(/[^\d.,-]/g, "");
  if (/,\d{1,2}$/.test(value) && !/\.\d{1,2}$/.test(value)) value = value.replace(/\./g, "").replace(",", ".");
  else value = value.replace(/,/g, "");
  return value ? Number(value) : NaN;
}
/** Enlaces de Google Drive y Dropbox para compartir → enlace directo al archivo. */
export function directImageUrl(raw: string) {
  const drive = raw.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]{10,})/);
  if (drive) return `https://drive.google.com/uc?export=download&id=${drive[1]}`;
  if (/^https:\/\/(www\.)?dropbox\.com\//.test(raw)) return raw.replace(/([?&])dl=0/, "$1dl=1").replace(/^(?!.*[?&]dl=1)(.*)$/, (url) => `${url}${url.includes("?") ? "&" : "?"}dl=1`);
  return raw;
}

/** Categorías separadas por «|», contra las listas de la tienda (corrientes, temas clínicos y etapas). */
function parseCategories(raw: string, warnings: string[]) {
  const result = { lifeStages: [] as LifeStage[], clinicalTopics: [] as ClinicalTopic[], theoreticalOrientations: [] as TheoreticalOrientation[] };
  for (const value of raw.split("|").map((part) => part.trim()).filter(Boolean)) {
    const key = fold(value); let found = false;
    for (const stage of lifeStages) if (fold(stage.name) === key) { result.lifeStages.push(stage.name); found = true; }
    for (const topic of clinicalTopics) if (fold(topic) === key) { result.clinicalTopics.push(topic); found = true; }
    for (const orientation of theoreticalOrientations) if (fold(orientation) === key) { result.theoreticalOrientations.push(orientation); found = true; }
    if (!found) warnings.push(`Categoría «${value}» no existe en la tienda; se ignora.`);
  }
  return result;
}

/** Convierte el CSV en filas validadas. Una celda vacía significa «no cambiar» al actualizar. */
export function readInventoryCsv(text: string): { rows: ImportRow[]; error?: string; columns: string[] } {
  if (text.length > CSV_LIMITS.bytes) return { rows: [], columns: [], error: "El archivo pesa más de 3 MB. Divídelo en partes." };
  const table = parseCsv(text);
  if (table.length < 2) return { rows: [], columns: [], error: "El archivo no tiene filas de libros (la primera fila debe ser el encabezado)." };
  if (table.length - 1 > CSV_LIMITS.rows) return { rows: [], columns: [], error: `Máximo ${CSV_LIMITS.rows} libros por archivo.` };
  const header = table[0].map(fold);
  const index = Object.fromEntries(Object.entries(COLUMNS).map(([field, aliases]) => [field, header.findIndex((name) => aliases.includes(name))])) as Record<keyof typeof COLUMNS, number>;
  if (index.title < 0 && index.isbn < 0) return { rows: [], columns: [], error: "Falta la columna «titulo» (o «isbn» para actualizar libros existentes)." };
  const columns = Object.entries(index).filter(([, position]) => position >= 0).map(([field]) => field);

  const seen = new Map<string, number>();
  const rows = table.slice(1).map((cells, offset): ImportRow => {
    const line = offset + 2; const errors: string[] = []; const warnings: string[] = []; const fields: ImportFields = {};
    const cell = (field: keyof typeof COLUMNS) => (index[field] >= 0 ? (cells[index[field]] ?? "").trim() : "");
    const text = (field: "title" | "author" | "publisher" | "description" | "language", max: number) => { const value = cell(field).replace(/\s+/g, " ").trim(); if (value) fields[field] = value.slice(0, max); };
    text("title", 200); text("author", 200); text("publisher", 120); text("description", 5000); text("language", 40);
    if (cell("price")) { const price = parsePrice(cell("price")); if (Number.isFinite(price) && price > 0 && price < 100000) fields.price = Math.round(price * 100) / 100; else errors.push(`Precio «${cell("price")}» no válido.`); }
    if (cell("stock")) { const stock = Number(cell("stock").replace(/[^\d-]/g, "")); if (Number.isInteger(stock) && stock >= 0 && stock < 100000) fields.stock = stock; else errors.push(`Existencias «${cell("stock")}» no válidas (número entero, 0 o más).`); }
    if (cell("isbn")) { const isbn = normalizeIsbn(cell("isbn")); if (isbn) fields.isbn = isbn; else warnings.push(`ISBN «${cell("isbn")}» no es válido; se ignora.`); }
    if (cell("year")) { const year = Number(cell("year").slice(0, 4)); if (year >= 1000 && year <= 2100) fields.year = year; else warnings.push(`Año «${cell("year")}» no válido; se ignora.`); }
    if (cell("pages")) { const pages = Number(cell("pages").replace(/\D/g, "")); if (pages > 0 && pages < 10000) fields.pages = pages; }
    if (cell("mexicanAuthor")) { const value = fold(cell("mexicanAuthor")); if (TRUE.has(value)) fields.mexicanAuthor = true; else if (FALSE.has(value)) fields.mexicanAuthor = false; else warnings.push(`«${cell("mexicanAuthor")}» en autor mexicano: usa sí o no.`); }
    if (cell("category")) Object.assign(fields, parseCategories(cell("category"), warnings));
    if (cell("imageUrl")) { const url = directImageUrl(cell("imageUrl")); try { if (new URL(url).protocol !== "https:") throw new Error(); fields.imageUrl = url; } catch { warnings.push("La imagen debe ser un enlace https público; se ignora."); } }
    const key = fields.isbn || (fields.title ? `t:${fold(fields.title)}|${fold(fields.author || "")}` : "");
    if (key && seen.has(key)) errors.push(`Repite el libro de la línea ${seen.get(key)}.`); else if (key) seen.set(key, line);
    if (!fields.title && !fields.isbn) errors.push("Falta el título.");
    return { line, fields, errors, warnings };
  });
  return { rows, columns };
}

const titleKey = (title: string, author: string) => `${fold(title)}|${fold(author)}`;

/** Decide qué hace cada fila contra el catálogo actual: actualizar (por ISBN, o título + autor) o crear. */
export function planImport(books: Pick<Book, "id" | "title" | "author" | "isbn" | "coverSource">[], rows: ImportRow[]): PlannedRow[] {
  const byIsbn = new Map<string, (typeof books)[number]>(); const byTitle = new Map<string, (typeof books)[number]>();
  for (const book of books) { const isbn = normalizeIsbn(book.isbn); if (isbn) byIsbn.set(isbn, book); byTitle.set(titleKey(book.title, book.author), book); }
  return rows.map((row) => {
    if (row.errors.length) return { ...row, action: "omitir" };
    const match = (row.fields.isbn && byIsbn.get(row.fields.isbn)) || (row.fields.title ? byTitle.get(titleKey(row.fields.title, row.fields.author || "")) : undefined);
    if (match) return { ...row, action: "actualizar", bookId: match.id, bookTitle: match.title, ...(match.coverSource ? { coverSource: match.coverSource } : {}) };
    const missing = [!row.fields.title && "título", !row.fields.price && "precio"].filter(Boolean);
    if (missing.length) return { ...row, action: "omitir", errors: [...row.errors, `Libro nuevo sin ${missing.join(" ni ")}.`] };
    return { ...row, action: "crear" };
  });
}
