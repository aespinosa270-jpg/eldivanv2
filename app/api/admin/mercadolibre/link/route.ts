import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { getCatalogBooks, getMlConnection, getMlSettings, linkBooksToMl } from "@/lib/admin-data";
import { buildCatalogReport, fetchSellerItems, reconcileMl } from "@/lib/mercadolibre";

export const maxDuration = 60;

// mode "preview": panorama del catálogo (vincular, importar, solo ML, solo tienda). No cambia nada.
// mode "apply": links the chosen pairs. stockFrom "ml" adopts Mercado Libre's quantity as the site stock; "site" keeps the site stock and pushes it to ML.
export async function POST(request: Request) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  if (!(await getMlConnection())) return NextResponse.json({ error: "Conecta primero tu cuenta de Mercado Libre." }, { status: 409 });
  const body = await request.json().catch(() => ({})) as { mode?: string; stockFrom?: string; links?: { bookId?: string; itemId?: string }[] };
  try {
    const [items, books, settings] = await Promise.all([fetchSellerItems(), getCatalogBooks(), getMlSettings()]);
    const report = buildCatalogReport(items, books, settings);
    if (body.mode !== "apply") return NextResponse.json(report);

    const chosen = new Map((body.links || []).filter((link) => link.bookId && link.itemId).map((link) => [`${link.bookId}|${link.itemId}`, true]));
    const fromMl = body.stockFrom !== "site";
    const links = report.proposals.filter((proposal) => chosen.has(`${proposal.bookId}|${proposal.itemId}`))
      .map((proposal) => ({ bookId: proposal.bookId, itemId: proposal.itemId, ...(proposal.isbn ? { isbn: proposal.isbn } : {}), ...(fromMl ? { stock: proposal.mlStock } : {}) }));
    if (!links.length) return NextResponse.json({ error: "No hay vínculos válidos para aplicar." }, { status: 400 });
    const linked = await linkBooksToMl(links);
    const sync = fromMl ? null : await reconcileMl();
    return NextResponse.json({ ok: true, linked, sync });
  } catch (error) {
    console.error("[mercadolibre] vincular:", error);
    return NextResponse.json({ error: "No se pudo consultar Mercado Libre. Intenta de nuevo en unos minutos." }, { status: 502 });
  }
}
