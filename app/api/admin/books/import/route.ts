import { after, NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { applyCatalogImport, previewCatalogImport, type CatalogImportRow } from "@/lib/admin-data";
import { readInventoryCsv } from "@/lib/csv-import";
import { downloadImage, storeBookImage } from "@/lib/image-store";
import { scheduleMlSync } from "@/lib/mercadolibre";
import { notifyRestocks } from "@/lib/order-flow";

export const runtime = "nodejs";
export const maxDuration = 300;

const CHUNK = 50;
// Portadas que ya están en un almacenamiento que la tienda sirve: se usan tal cual, sin descargar.
const servedImage = (url: string) => { try { const { hostname } = new URL(url); return /\.public\.blob\.vercel-storage\.com$/i.test(hostname) || /\.mlstatic\.com$/i.test(hostname); } catch { return false; } };

async function pool<T, R>(items: T[], size: number, task: (item: T) => Promise<R>) {
  const results: R[] = new Array(items.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (next < items.length) { const index = next++; results[index] = await task(items[index]); } }));
  return results;
}

/**
 * Importación de inventario por CSV.
 * - `mode: "preview"`: valida todo el archivo y dice qué se crearía o actualizaría. No escribe.
 * - `mode: "apply"` con `from`: aplica 50 filas a partir de esa posición (el panel llama tanda por tanda).
 * El archivo se vuelve a leer y validar en el servidor en cada llamada: no se confía en lo que manda el navegador.
 */
export async function POST(request: Request) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const body = await request.json().catch(() => null) as { csv?: unknown; mode?: unknown; from?: unknown } | null;
  if (!body || typeof body.csv !== "string") return NextResponse.json({ error: "Falta el archivo." }, { status: 400 });
  const parsed = readInventoryCsv(body.csv);
  if (parsed.error) return NextResponse.json({ error: parsed.error }, { status: 400 });

  if (body.mode !== "apply") {
    const plan = await previewCatalogImport(parsed.rows);
    const count = (action: string) => plan.filter((row) => row.action === action).length;
    return NextResponse.json({
      columns: parsed.columns, total: plan.length, create: count("crear"), update: count("actualizar"), skip: count("omitir"),
      rows: plan.map((row) => ({ line: row.line, action: row.action, title: row.fields.title || row.bookTitle || row.fields.isbn || "", bookTitle: row.bookTitle, errors: row.errors, warnings: row.warnings })),
    });
  }

  const from = Math.max(0, Math.floor(Number(body.from) || 0));
  const slice = parsed.rows.slice(from, from + CHUNK);
  const plan = await previewCatalogImport(slice);
  const imageWarnings: { line: number; reason: string }[] = [];
  const rows = await pool(plan, 4, async (row): Promise<CatalogImportRow | null> => {
    if (row.action === "omitir") return null;
    const url = row.fields.imageUrl;
    let coverImage: string | undefined;
    if (url && servedImage(url)) coverImage = url;
    else if (url && url !== row.coverSource) {
      const image = await downloadImage(url);
      if (image.ok) { try { coverImage = await storeBookImage(image.bytes, image.extension); } catch (error) { imageWarnings.push({ line: row.line, reason: error instanceof Error ? error.message : "no se pudo guardar" }); } }
      else imageWarnings.push({ line: row.line, reason: `la portada ${image.reason}` });
    }
    return { line: row.line, action: row.action, fields: row.fields, ...(coverImage ? { coverImage } : {}) };
  });
  const result = await applyCatalogImport(rows.filter((row): row is CatalogImportRow => row !== null));
  if (result.created || result.stockChanged) {
    after(() => notifyRestocks().catch((error) => console.error("[reposición]", error)));
    scheduleMlSync();
  }
  const next = from + CHUNK < parsed.rows.length ? from + CHUNK : null;
  return NextResponse.json({ ...result, skipped: [...plan.filter((row) => row.action === "omitir").map((row) => ({ line: row.line, reason: row.errors.join(" ") })), ...result.skipped], imageWarnings, next, total: parsed.rows.length });
}
