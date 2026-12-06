import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { deleteBooks } from "@/lib/admin-data";
import { logEvent } from "@/lib/events";

// Borra varios libros (p. ej. los productos de prueba). Pide confirmar escribiendo BORRAR; los que tienen pedidos se conservan.
export async function POST(request: Request) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const body = await request.json().catch(() => ({})) as { ids?: unknown; confirm?: unknown };
  const ids = Array.isArray(body.ids) ? body.ids.filter((id): id is string => typeof id === "string" && id.length > 0 && id.length < 100) : [];
  if (body.confirm !== "BORRAR") return NextResponse.json({ error: "Escribe BORRAR para confirmar." }, { status: 400 });
  if (!ids.length || ids.length > 500) return NextResponse.json({ error: "Elige entre 1 y 500 libros." }, { status: 400 });
  const result = await deleteBooks(ids);
  if (result.deleted.length) await logEvent("catalogo", "info", `Se borraron ${result.deleted.length} libro(s) en lote.`);
  return NextResponse.json({ ok: true, ...result });
}
