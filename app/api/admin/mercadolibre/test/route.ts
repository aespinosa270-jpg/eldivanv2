import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { getMlConnection } from "@/lib/admin-data";
import { checkMlConnection } from "@/lib/mercadolibre";
import { logEvent } from "@/lib/events";

// Prueba el vínculo OAuth con una llamada real: renueva el token si hace falta y cuenta publicaciones activas/pausadas.
export async function POST() {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  if (!(await getMlConnection())) return NextResponse.json({ error: "Conecta primero tu cuenta de Mercado Libre." }, { status: 409 });
  try {
    return NextResponse.json(await checkMlConnection());
  } catch (error) {
    await logEvent("mercadolibre", "error", `Prueba de conexión falló: ${error instanceof Error ? error.message : error}`);
    return NextResponse.json({ error: "Mercado Libre rechazó la conexión. Vuelve a conectar la cuenta (Desconectar → Conectar)." }, { status: 502 });
  }
}
