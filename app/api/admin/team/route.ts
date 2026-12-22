import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminIdentity } from "@/lib/admin-auth";
import { AdminAccessError, cancelAdminInvite, createAdminInvite, listAdminAccess, revokeAdminUser } from "@/lib/admin-data";

// Cuentas de administración. Solo la dueña (credenciales de Vercel) invita, cancela invitaciones o quita accesos.
async function ownerOnly() {
  const identity = await getAdminIdentity();
  if (!identity) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  if (identity.role !== "owner") return NextResponse.json({ error: "Solo la cuenta principal puede administrar accesos." }, { status: 403 });
  return null;
}

export async function GET() {
  const denied = await ownerOnly(); if (denied) return denied;
  return NextResponse.json(await listAdminAccess());
}

// { action: "invite", name } → devuelve el enlace (se muestra una sola vez) · { action: "revoke" | "cancel", id }
export async function POST(request: Request) {
  const denied = await ownerOnly(); if (denied) return denied;
  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  try {
    if (body.action === "invite") {
      const token = randomBytes(32).toString("base64url");
      const invite = await createAdminInvite(String(body.name || ""), "owner", token);
      const link = new URL(`/administracion/invitacion?token=${token}`, request.url).toString();
      return NextResponse.json({ ok: true, invite, link, ...(await listAdminAccess()) });
    }
    if ((body.action === "revoke" || body.action === "cancel") && typeof body.id === "string") {
      await (body.action === "revoke" ? revokeAdminUser(body.id) : cancelAdminInvite(body.id));
      return NextResponse.json({ ok: true, ...(await listAdminAccess()) });
    }
    return NextResponse.json({ error: "Acción inválida." }, { status: 400 });
  } catch (error) {
    if (error instanceof AdminAccessError) return NextResponse.json({ error: error.message }, { status: 400 });
    throw error;
  }
}
