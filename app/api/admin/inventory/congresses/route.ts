import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { createCongress, getCongressDetail, InventoryError, listCongresses, setCongressStatus } from "@/lib/admin-data";

export const dynamic = "force-dynamic";
const unauthorized = () => NextResponse.json({ error: "Tu sesión terminó. Vuelve a entrar." }, { status: 401 });
const isDate = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

/** Sin parámetros: lista de congresos con totales. ?id=…: detalle por libro. */
export async function GET(request: Request) {
  if (!(await hasAdminSession())) return unauthorized();
  const id = new URL(request.url).searchParams.get("id");
  try {
    if (id) {
      const congress = await getCongressDetail(id.slice(0, 40));
      return congress ? NextResponse.json({ congress }) : NextResponse.json({ error: "No se encontró el congreso." }, { status: 404 });
    }
    return NextResponse.json({ congresses: await listCongresses() });
  } catch (error) {
    console.error("[inventario] congresos:", error);
    return NextResponse.json({ error: "No se pudieron cargar los congresos." }, { status: 500 });
  }
}

/** { action: "create", name, startsOn?, endsOn?, note? } | { action: "close" | "reopen", id } */
export async function POST(request: Request) {
  if (!(await hasAdminSession())) return unauthorized();
  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  try {
    if (body.action === "create") {
      const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
      if (name.length < 3) return NextResponse.json({ error: "Escribe el nombre del congreso." }, { status: 400 });
      const startsOn = isDate(body.startsOn) ? body.startsOn : undefined; const endsOn = isDate(body.endsOn) ? body.endsOn : undefined;
      if (startsOn && endsOn && endsOn < startsOn) return NextResponse.json({ error: "La fecha de fin es anterior a la de inicio." }, { status: 400 });
      const note = typeof body.note === "string" ? body.note.trim().slice(0, 300) : "";
      return NextResponse.json({ congress: await createCongress({ name, startsOn, endsOn, note: note || undefined }) });
    }
    if ((body.action === "close" || body.action === "reopen") && typeof body.id === "string") {
      return NextResponse.json({ congress: await setCongressStatus(body.id.slice(0, 40), body.action === "close" ? "cerrado" : "abierto") });
    }
    return NextResponse.json({ error: "Acción inválida." }, { status: 400 });
  } catch (error) {
    if (error instanceof InventoryError) return NextResponse.json({ error: error.message }, { status: 409 });
    console.error("[inventario] congresos:", error);
    return NextResponse.json({ error: "No se pudo guardar el congreso." }, { status: 500 });
  }
}
