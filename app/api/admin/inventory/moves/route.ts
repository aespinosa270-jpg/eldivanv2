import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { listInventoryMoves } from "@/lib/admin-data";
import { movesToCsv } from "@/lib/inventory";

export const dynamic = "force-dynamic";

/** Historial de movimientos. ?congressId=… filtra; ?before=<id> pagina; ?format=csv descarga (hasta 5,000 movimientos). */
export async function GET(request: Request) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "Tu sesión terminó. Vuelve a entrar." }, { status: 401 });
  const params = new URL(request.url).searchParams;
  const csv = params.get("format") === "csv";
  try {
    const moves = await listInventoryMoves({ congressId: params.get("congressId")?.slice(0, 40) || undefined, beforeId: params.get("before") || undefined, limit: csv ? 5000 : Number(params.get("limit")) || 100 });
    if (!csv) return NextResponse.json({ moves });
    const stamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(movesToCsv(moves), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="movimientos-inventario-${stamp}.csv"`, "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[inventario] historial:", error);
    return NextResponse.json({ error: "No se pudo cargar el historial." }, { status: 500 });
  }
}
