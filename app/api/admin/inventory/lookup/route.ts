import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { findBooksByCode, searchInventoryBooks } from "@/lib/admin-data";

export const dynamic = "force-dynamic";

/** ?code=<código de barras> busca por ISBN; ?q=<texto> busca por título, autor o editorial. */
export async function GET(request: Request) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "Tu sesión terminó. Vuelve a entrar." }, { status: 401 });
  const params = new URL(request.url).searchParams;
  const code = (params.get("code") || "").trim().slice(0, 40);
  const text = (params.get("q") || "").trim().slice(0, 100);
  if (!code && text.length < 2) return NextResponse.json({ error: "Escanea un código o escribe al menos dos letras." }, { status: 400 });
  try {
    const books = code ? await findBooksByCode(code) : await searchInventoryBooks(text);
    return NextResponse.json({ books });
  } catch (error) {
    console.error("[inventario] búsqueda:", error);
    return NextResponse.json({ error: "No se pudo buscar el libro. Intenta de nuevo." }, { status: 500 });
  }
}
