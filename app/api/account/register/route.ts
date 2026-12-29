import { NextResponse } from "next/server";
import { createCustomerAccount } from "@/lib/admin-data";
import { createCustomerSession, customerCookieName, customerSessionMaxAge, hashCustomerPassword } from "@/lib/customer-auth";
import { accountHref, readReturnPath } from "@/lib/return-path";
import { isEmail, isRateLimited } from "@/lib/security";

export async function POST(request: Request) {
  if (await isRateLimited(request, "register", 6, 3600)) return NextResponse.redirect(new URL("/cuenta?error=limite", request.url), 303);
  const form = await request.formData();
  const back = readReturnPath(form.get("volver"));
  const name = String(form.get("name") || "").trim().slice(0, 100);
  const email = String(form.get("email") || "").trim().toLowerCase();
  const password = String(form.get("password") || "");
  if (name.length < 2 || !isEmail(email) || password.length < 12 || password.length > 200) {
    return NextResponse.redirect(new URL(accountHref(back, { error: "datos" }), request.url), 303);
  }
  try {
    const passwordHash = hashCustomerPassword(password);
    await createCustomerAccount({ name, email, passwordHash });
    const response = NextResponse.redirect(new URL(back ? `${back}#resenas` : "/cuenta", request.url), 303);
    response.cookies.set(customerCookieName, createCustomerSession(email, passwordHash), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: customerSessionMaxAge });
    return response;
  } catch {
    return NextResponse.redirect(new URL(accountHref(back, { error: "registro" }), request.url), 303);
  }
}
