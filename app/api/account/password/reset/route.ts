import { NextResponse } from "next/server";
import { consumePasswordReset } from "@/lib/admin-data";
import { hashCustomerPassword } from "@/lib/customer-auth";
import { isRateLimited } from "@/lib/security";

export async function POST(request: Request) {
  const form = await request.formData();
  const token = String(form.get("token") || "").slice(0, 100);
  const password = String(form.get("password") || "");
  const back = (query: string) => NextResponse.redirect(new URL(`/cuenta/restablecer?token=${encodeURIComponent(token)}&${query}`, request.url), 303);
  if (await isRateLimited(request, "reset", 10, 3600)) return back("error=limite");
  if (password.length < 12 || password.length > 200) return back("error=corta");
  const email = await consumePasswordReset(token, hashCustomerPassword(password));
  if (!email) return back("error=invalido");
  return NextResponse.redirect(new URL("/cuenta?error=restablecida", request.url), 303);
}
