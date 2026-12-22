import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminIdentity, type AdminIdentity } from "@/lib/admin-auth";
import { AdminAccessError, cancelAdminInvite, createAdminInvite, listAdminAccess, revokeAdminUser } from "@/lib/admin-data";

// Cuentas de administración. Todas son cuentas maestras: cualquiera invita, cancela invitaciones o quita accesos.
// Nadie se quita el acceso a sí mismo, y la cuenta principal (credenciales de Vercel) no se puede quitar desde aquí.
const me = (identity: AdminIdentity) => (identity.role === "admin" ? identity.id : null);

export async function GET() {
  const identity = await getAdminIdentity();
  if (!identity) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  return NextResponse.json({ ...(await listAdminAccess()), me: me(identity) });
}

// { action: "invite", name } → devuelve el enlace (se muestra una sola vez) · { action: "revoke" | "cancel", id }
export async function POST(request: Request) {
  const identity = await getAdminIdentity();
  if (!identity) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  try {
    if (body.action === "invite") {
      const token = randomBytes(32).toString("base64url");
      const invite = await createAdminInvite(String(body.name || ""), identity.role === "owner" ? "owner" : identity.username, token);
      const link = new URL(`/administracion/invitacion?token=${token}`, request.url).toString();
      return NextResponse.json({ ok: true, invite, link, ...(await listAdminAccess()), me: me(identity) });
    }
    if ((body.action === "revoke" || body.action === "cancel") && typeof body.id === "string") {
      if (body.action === "revoke" && body.id === me(identity)) return NextResponse.json({ error: "No puedes quitar tu propio acceso. Pídeselo a otra cuenta de administración." }, { status: 400 });
      await (body.action === "revoke" ? revokeAdminUser(body.id) : cancelAdminInvite(body.id));
      return NextResponse.json({ ok: true, ...(await listAdminAccess()), me: me(identity) });
    }
    return NextResponse.json({ error: "Acción inválida." }, { status: 400 });
  } catch (error) {
    if (error instanceof AdminAccessError) return NextResponse.json({ error: error.message }, { status: 400 });
    throw error;
  }
}
