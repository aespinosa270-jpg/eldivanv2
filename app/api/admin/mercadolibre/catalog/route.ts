import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { getMlConnection, getMlSettings, importMlBooks, setMlItemOverride } from "@/lib/admin-data";
import { draftsForItems, isExcludedItem, needsWordingReview, syncPricesFromMl } from "@/lib/mercadolibre";
import { logEvent } from "@/lib/events";

export const maxDuration = 60;

/** Lote máximo por llamada: el panel importa el catálogo completo en varias llamadas, con barra de avance. */
const IMPORT_CHUNK = 40;
const itemId = (value: unknown) => (typeof value === "string" && /^MLM\d{5,20}$/i.test(value.trim()) ? value.trim().toUpperCase() : null);

// action "import":   da de alta como libros nuevos hasta 40 publicaciones (las usadas y las «solo ML» se saltan).
// action "override": marca una publicación como solo ML ("excluir"), la incluye aunque sea usada ("incluir") o vuelve a lo automático (null).
// action "prices":   lee el precio actual en ML de los libros vinculados y, si la regla de precio está activa, recalcula el de la tienda.
export async function POST(request: Request) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  if (!(await getMlConnection())) return NextResponse.json({ error: "Conecta primero tu cuenta de Mercado Libre." }, { status: 409 });
  const body = await request.json().catch(() => ({})) as { action?: string; itemIds?: unknown[]; itemId?: unknown; value?: unknown };
  try {
    if (body.action === "override") {
      const id = itemId(body.itemId);
      if (!id || ![null, "excluir", "incluir"].includes(body.value as string | null)) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
      await setMlItemOverride(id, body.value as "excluir" | "incluir" | null);
      return NextResponse.json({ ok: true });
    }
    if (body.action === "import") {
      const ids = [...new Set((body.itemIds || []).map(itemId).filter((id): id is string => Boolean(id)))];
      if (!ids.length || ids.length > IMPORT_CHUNK) return NextResponse.json({ error: `Envía entre 1 y ${IMPORT_CHUNK} publicaciones por lote.` }, { status: 400 });
      const settings = await getMlSettings();
      const prepared = await draftsForItems(ids);
      const allowed = prepared.filter(({ item }) => !isExcludedItem(item, settings));
      const result = await importMlBooks(allowed.map(({ draft }) => draft));
      const found = new Set(prepared.map(({ item }) => item.id));
      for (const { item } of prepared) if (isExcludedItem(item, settings)) result.skipped.push({ itemId: item.id, title: item.title, reason: item.condition === "used" ? "Usado: se queda solo en Mercado Libre." : "Marcada como solo Mercado Libre." });
      for (const id of ids) if (!found.has(id)) result.skipped.push({ itemId: id, title: id, reason: "No se encontró en tu cuenta de Mercado Libre." });
      const createdIds = new Set(result.created.map((entry) => entry.itemId));
      const review = allowed.filter(({ item, draft }) => createdIds.has(item.id) && needsWordingReview(draft)).map(({ draft }) => ({ itemId: draft.mlItemId, title: draft.title }));
      const incomplete = allowed.filter(({ item, draft }) => createdIds.has(item.id) && (!draft.author || !draft.publisher || !draft.year)).map(({ draft }) => ({ itemId: draft.mlItemId, title: draft.title }));
      if (result.created.length) await logEvent("mercadolibre", "info", `Importados ${result.created.length} libro(s) desde Mercado Libre.`);
      return NextResponse.json({ ok: true, ...result, review, incomplete });
    }
    if (body.action === "prices") {
      return NextResponse.json({ ok: true, ...(await syncPricesFromMl()) });
    }
    return NextResponse.json({ error: "Acción desconocida." }, { status: 400 });
  } catch (error) {
    console.error("[mercadolibre] catálogo:", error);
    return NextResponse.json({ error: "No se pudo consultar Mercado Libre. Intenta de nuevo en unos minutos." }, { status: 502 });
  }
}
