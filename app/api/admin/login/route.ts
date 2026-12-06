import { NextResponse } from "next/server";
import { isRateLimited } from "@/lib/security";
import { adminCookieName, adminSessionMaxAge, createAdminSession, verifyAdminCredentials } from "@/lib/admin-auth";

export async function POST(request: Request) {
  if (await isRateLimited(request, "admin-login", 6, 900)) return NextResponse.redirect(new URL("/administracion?error=limite", request.url), 303);
  const form = await request.formData();
  // Solo se regresa a páginas del propio panel (evita redirecciones abiertas).
  const nextPath = String(form.get("next") || "");
  const back = /^\/administracion(\/[a-z-]+)?$/.test(nextPath) ? nextPath : "/administracion";
  const username = String(form.get("username") || "");
  const password = String(form.get("password") || "");
  if (!verifyAdminCredentials(username, password)) {
    return NextResponse.redirect(new URL(`${back}?error=1`, request.url), 303);
  }
  const response = NextResponse.redirect(new URL(back, request.url), 303);
  response.cookies.set(adminCookieName, createAdminSession(), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: adminSessionMaxAge,
  });
  return response;
}

