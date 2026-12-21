import { NextResponse } from "next/server";
import { isRateLimited } from "@/lib/security";
import { adminCookieName, adminSessionMaxAge, createAdminSession } from "@/lib/admin-auth";
import { acceptAdminInvite, AdminAccessError } from "@/lib/admin-data";
import { hashCustomerPassword } from "@/lib/customer-auth";

// Formulario de /administracion/invitacion: la persona invitada elige usuario y contraseña.
export async function POST(request: Request) {
  const form = await request.formData();
  const token = String(form.get("token") || "");
  const back = (error: string) => NextResponse.redirect(new URL(`/administracion/invitacion?token=${encodeURIComponent(token)}&error=${encodeURIComponent(error)}`, request.url), 303);
  if (await isRateLimited(request, "admin-invite", 10, 900)) return back("Demasiados intentos. Espera unos minutos.");
  const username = String(form.get("username") || "");
  const name = String(form.get("name") || "");
  const password = String(form.get("password") || "");
  if (password.length < 10 || password.length > 200) return back("La contraseña debe tener al menos 10 caracteres.");
  if (password !== String(form.get("confirm") || "")) return back("Las contraseñas no coinciden.");
  try {
    const user = await acceptAdminInvite(token, { username, name, passwordHash: hashCustomerPassword(password) }, [process.env.ADMIN_USERNAME || ""]);
    const response = NextResponse.redirect(new URL("/administracion", request.url), 303);
    response.cookies.set(adminCookieName, createAdminSession({ id: user.id, passwordHash: user.passwordHash }), {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: adminSessionMaxAge,
    });
    return response;
  } catch (error) {
    if (error instanceof AdminAccessError) return back(error.message);
    throw error;
  }
}
