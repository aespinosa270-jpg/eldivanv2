import { after, NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { adjustBookStock } from "@/lib/admin-data";
import { scheduleMlSync } from "@/lib/mercadolibre";
import { notifyRestocks } from "@/lib/order-flow";

// Quick restock from the catalog table: { id, add } adds copies (negative removes). Books also listed on Mercado Libre are synced afterwards.
export async function POST(request: Request) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const add = Number(body.add);
  if (typeof body.id !== "string" || !Number.isInteger(add) || add === 0 || Math.abs(add) > 10000) return NextResponse.json({ error: "Indica cuántas piezas agregar (número entero)." }, { status: 400 });
  try {
    const book = await adjustBookStock(body.id, add);
    after(() => notifyRestocks().catch((error) => console.error("[reposición]", error)));
    scheduleMlSync();
    return NextResponse.json({ book });
  } catch { return NextResponse.json({ error: "No se encontró el libro." }, { status: 404 }); }
}
