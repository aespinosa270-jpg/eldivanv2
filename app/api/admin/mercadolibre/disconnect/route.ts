import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { saveMlConnection } from "@/lib/admin-data";

// Forgets the tokens. Book links stay, so reconnecting resumes syncing without redoing the pairing.
export async function POST() {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  await saveMlConnection(null);
  return NextResponse.json({ ok: true });
}
