import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { getMlConnection } from "@/lib/admin-data";
import { pollRecentMlOrders, reconcileMl } from "@/lib/mercadolibre";

export const maxDuration = 60;

// Manual "sync now": pulls recent Mercado Libre sales first (so shared stock is up to date), then pushes stock differences.
export async function POST() {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  if (!(await getMlConnection())) return NextResponse.json({ error: "Conecta primero tu cuenta de Mercado Libre." }, { status: 409 });
  try {
    const orders = await pollRecentMlOrders(7);
    const stock = await reconcileMl();
    return NextResponse.json({ ok: true, orders, stock });
  } catch (error) {
    console.error("[mercadolibre] sincronizar:", error);
    return NextResponse.json({ error: "No se pudo sincronizar con Mercado Libre." }, { status: 502 });
  }
}
