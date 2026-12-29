import { NextResponse } from "next/server";
import { getCustomerAuth } from "@/lib/admin-data";
import { createCustomerSession, customerCookieName, customerSessionMaxAge, verifyCustomerPassword } from "@/lib/customer-auth";
import { accountHref, readReturnPath } from "@/lib/return-path";
import { isRateLimited } from "@/lib/security";

export async function POST(request: Request) {
  const form = await request.formData();
  const email = String(form.get("email") || "").trim().toLowerCase().slice(0, 254);
  const back = readReturnPath(form.get("volver"));
  const password = String(form.get("password") || "").slice(0, 200);
  // Two buckets: many attempts from one address, and many attempts against one account.
  if (await isRateLimited(request, "login-ip", 20, 900) || await isRateLimited(request, "login-account", 8, 900, email)) {
    return NextResponse.redirect(new URL(accountHref(back, { error: "limite" }), request.url), 303);
  }
  const account = await getCustomerAuth(email);
  if (!account || !verifyCustomerPassword(password, account.passwordHash)) return NextResponse.redirect(new URL(accountHref(back, { error: "acceso" }), request.url), 303);
  const response = NextResponse.redirect(new URL(back ? `${back}#resenas` : "/cuenta", request.url), 303);
  response.cookies.set(customerCookieName, createCustomerSession(email, account.passwordHash), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: customerSessionMaxAge });
  return response;
}
