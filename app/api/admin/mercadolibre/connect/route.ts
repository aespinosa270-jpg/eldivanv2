import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { signToken } from "@/lib/security";
import { mlAuthUrl, mlConfigured } from "@/lib/mercadolibre";

const STATE_COOKIE = "eldivan_ml_state";

// Starts the OAuth flow. The signed `state` is also kept in a short-lived cookie so the callback can prove the same admin started it.
export async function GET(request: Request) {
  if (!(await hasAdminSession())) return NextResponse.redirect(new URL("/administracion", request.url));
  if (!mlConfigured()) return NextResponse.redirect(new URL("/administracion?ml=sin-configurar", request.url));
  const nonce = randomBytes(16).toString("base64url");
  const state = `${nonce}.${signToken("ml-state", nonce)}`;
  const response = NextResponse.redirect(mlAuthUrl(state));
  response.cookies.set(STATE_COOKIE, state, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/admin/mercadolibre", maxAge: 600 });
  return response;
}
