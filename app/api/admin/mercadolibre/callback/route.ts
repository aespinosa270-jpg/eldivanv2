import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { verifyToken } from "@/lib/security";
import { connectWithCode } from "@/lib/mercadolibre";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const back = (flag: string) => { const response = NextResponse.redirect(new URL(`/administracion?ml=${flag}`, request.url)); response.cookies.delete({ name: "eldivan_ml_state", path: "/api/admin/mercadolibre" }); return response; };
  if (!(await hasAdminSession())) return NextResponse.redirect(new URL("/administracion", request.url));
  const state = url.searchParams.get("state") || ""; const code = url.searchParams.get("code");
  const cookie = request.headers.get("cookie")?.split(";").map((part) => part.trim()).find((part) => part.startsWith("eldivan_ml_state="))?.slice("eldivan_ml_state=".length) || "";
  const [nonce = "", signature = ""] = state.split(".");
  if (!code || !state || state !== cookie || !nonce || !verifyToken("ml-state", nonce, signature)) return back("error");
  try { await connectWithCode(code); return back("conectado"); }
  catch (error) { console.error("[mercadolibre] No se pudo conectar:", error); return back("error"); }
}
