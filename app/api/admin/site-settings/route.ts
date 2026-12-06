import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { defaultShippingSettings, getSiteSettings, saveSiteSettings, type SiteSettings } from "@/lib/admin-data";

const palettes = ["navy", "beige", "olive", "rojo"] as const;
const accents = ["beige", "olive", "rose"] as const;
export async function PUT(request: Request) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const body = await request.json();
  const threshold = Math.round(Number(body.shipping?.freeThreshold) * 100) / 100;
  if (body.shipping && (!Number.isFinite(threshold) || threshold < 1 || threshold > 100000)) return NextResponse.json({ error: "El monto para envío gratis debe estar entre $1 y $100,000." }, { status: 400 });
  const settings: SiteSettings = {
    shipping: body.shipping ? { freeEnabled: Boolean(body.shipping.freeEnabled), freeThreshold: threshold } : { ...defaultShippingSettings, ...(await getSiteSettings()).shipping },
    promotion: {
      enabled: Boolean(body.promotion?.enabled),
      eyebrow: String(body.promotion?.eyebrow || "").trim().slice(0, 45),
      title: String(body.promotion?.title || "").trim().slice(0, 100),
      description: String(body.promotion?.description || "").trim().slice(0, 220),
      buttonLabel: String(body.promotion?.buttonLabel || "").trim().slice(0, 30),
      href: String(body.promotion?.href || "/catalogo").trim(),
      palette: palettes.includes(body.promotion?.palette) ? body.promotion.palette : "navy",
    },
    hero: {
      title: String(body.hero?.title || "").trim().slice(0, 100),
      description: String(body.hero?.description || "").trim().slice(0, 220),
      accent: accents.includes(body.hero?.accent) ? body.hero.accent : "beige",
    },
  };
  if (!settings.promotion.eyebrow || !settings.promotion.title || !settings.promotion.description || !settings.promotion.buttonLabel || !settings.hero.title || !settings.hero.description || !settings.promotion.href.startsWith("/") || settings.promotion.href.startsWith("//")) return NextResponse.json({ error: "Completa los textos y usa un enlace interno de la tienda." }, { status: 400 });
  return NextResponse.json({ settings: await saveSiteSettings(settings) });
}
