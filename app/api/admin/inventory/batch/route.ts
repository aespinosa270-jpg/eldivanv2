import { after, NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { applyInventoryBatch, InventoryError } from "@/lib/admin-data";
import { logEvent } from "@/lib/events";
import { cleanBatchLines, INVENTORY_KINDS, isValidBatchKey, kindLabel, type InventoryKind } from "@/lib/inventory";
import { scheduleMlSync } from "@/lib/mercadolibre";
import { notifyRestocks } from "@/lib/order-flow";

export const dynamic = "force-dynamic";

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/**
 * Aplica un lote escaneado: { key, kind, congressId?, note?, actor?, lines: [{ bookId, quantity }] }.
 * Todo o nada. La misma `key` nunca se aplica dos veces (el teléfono la reenvía si se cayó la red).
 */
export async function POST(request: Request) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "Tu sesión terminó. Vuelve a entrar; el lote sigue guardado en el teléfono." }, { status: 401 });
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  if (!isValidBatchKey(body.key)) return NextResponse.json({ error: "Falta la clave del lote." }, { status: 400 });
  if (!INVENTORY_KINDS.includes(body.kind as InventoryKind)) return NextResponse.json({ error: "Tipo de movimiento inválido." }, { status: 400 });
  const kind = body.kind as InventoryKind;
  const lines = cleanBatchLines(body.lines);
  if (typeof lines === "string") return NextResponse.json({ error: lines }, { status: 400 });
  const congressId = kind === "entrada" ? undefined : text(body.congressId, 40) || undefined;
  try {
    const result = await applyInventoryBatch({ key: body.key, kind, congressId, note: text(body.note, 200) || undefined, actor: text(body.actor, 60) || undefined, lines });
    if (!result.replayed) {
      const pieces = result.lines.reduce((sum, line) => sum + line.quantity, 0);
      after(() => logEvent("inventario", "info", `${kindLabel[kind]}: ${pieces} pieza(s) de ${result.lines.length} título(s).`, congressId));
      scheduleMlSync();
      if (kind !== "salida_congreso") after(() => notifyRestocks().catch((error) => console.error("[reposición]", error)));
    }
    return NextResponse.json({ result });
  } catch (error) {
    if (error instanceof InventoryError) return NextResponse.json({ error: error.message, lineErrors: error.lineErrors }, { status: 409 });
    console.error("[inventario] lote:", error);
    await logEvent("inventario", "error", `No se pudo aplicar un lote (${kindLabel[kind]}): ${error instanceof Error ? error.message : error}`);
    return NextResponse.json({ error: "No se pudo guardar el lote. Sigue guardado en el teléfono; se reintentará." }, { status: 500 });
  }
}
