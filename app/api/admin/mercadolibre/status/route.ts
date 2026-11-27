import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { getCatalogBooks, getMlConnection } from "@/lib/admin-data";
import { mlConfigured, mlPriceFor, mlRedirectUri } from "@/lib/mercadolibre";
import { siteUrl } from "@/lib/site";

export async function GET() {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const connection = await getMlConnection(); const books = await getCatalogBooks();
  const linked = books.filter((book) => book.mlItemId);
  return NextResponse.json({
    configured: mlConfigured(), connected: Boolean(connection), nickname: connection?.nickname, userId: connection?.userId, connectedAt: connection?.connectedAt, lastOrderPollAt: connection?.lastOrderPollAt,
    redirectUri: mlRedirectUri(), webhookUrl: `${siteUrl()}/api/webhooks/mercadolibre`, syncPrice: mlPriceFor({ price: 100 } as never) !== undefined,
    totalBooks: books.length, linked: linked.map((book) => ({ id: book.id, title: book.title, itemId: book.mlItemId, stock: book.stock, syncedStock: book.mlSynced?.stock, syncedAt: book.mlSynced?.at })),
  });
}
