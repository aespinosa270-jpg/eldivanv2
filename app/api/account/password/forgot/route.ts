import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createPasswordReset } from "@/lib/admin-data";
import { sendMail, templates } from "@/lib/email";
import { isEmail, isRateLimited } from "@/lib/security";
import { siteUrl } from "@/lib/site";

export async function POST(request: Request) {
  const form = await request.formData();
  const email = String(form.get("email") || "").trim().toLowerCase();
  const done = NextResponse.redirect(new URL("/cuenta/recuperar?enviado=1", request.url), 303);
  if (!isEmail(email)) return done;
  if (await isRateLimited(request, "forgot-ip", 6, 3600) || await isRateLimited(request, "forgot-account", 3, 3600, email)) return done;
  // The answer is identical whether or not the account exists, so this form cannot be used to discover customers.
  const token = randomBytes(32).toString("base64url");
  if (await createPasswordReset(email, token)) await sendMail(templates.passwordReset(email, `${siteUrl()}/cuenta/restablecer?token=${token}`));
  return done;
}
