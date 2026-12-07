import { describe, expect, it } from "vitest";
import { goLiveChecks } from "@/lib/go-live";

const ok = (id: string) => ({ id, label: id, ok: true, checks: [], notes: [] });
const book = (id: string, extra: Record<string, unknown> = {}) => ({ id, author: "Autora", publisher: "Grama", description: "Libro", coverImage: "https://x.public.blob.vercel-storage.com/a.jpg", weightKg: 0.4, ...extra });
const level = (checks: ReturnType<typeof goLiveChecks>) => Object.fromEntries(checks.map((item) => [item.id, item.level]));

describe("ready to sell", () => {
  it("flags test credentials, missing legal data, demo books and weak admin passwords", () => {
    const checks = goLiveChecks({
      env: { SITE_URL: "https://eldivanv2.vercel.app", MP_ACCESS_TOKEN: "TEST-123", FACTURAPI_KEY: "sk_test_x", ADMIN_PASSWORD: "corta" },
      integrations: [ok("sitio"), ok("correo"), ok("facturapi"), ok("skydropx")],
      books: [book("seed-1"), book("b2", { author: "Autor demostrativo" }), book("b3", { coverImage: undefined, weightKg: undefined })],
      demoIds: ["seed-1"], mlConnected: false, draftTexts: ["introducción"],
    });
    expect(level(checks)).toMatchObject({ dominio: "falta", pagos: "falta", facturas: "falta", legal: "falta", admin: "falta", demo: "falta", catalogo: "listo", whatsapp: "revisar", mercadolibre: "revisar", portadas: "revisar", peso: "revisar", textos: "revisar", envios: "listo", correo: "listo" });
    expect(checks.find((item) => item.id === "demo")?.detail).toMatch(/^2 libro/);
    expect(JSON.stringify(checks)).not.toContain("TEST-123");
  });

  it("is all green with production settings and a real catalog", () => {
    const checks = goLiveChecks({
      env: { SITE_URL: "https://eldivan-mundopsicoanalitico.com.mx", MP_ACCESS_TOKEN: "APP_USR-1", MP_WEBHOOK_SECRET: "s", FACTURAPI_KEY: "sk_live_x", EMAIL_FROM: "El Diván <hola@eldivan-mundopsicoanalitico.com.mx>", LEGAL_NAME: "N", LEGAL_ADDRESS: "D", ADMIN_PASSWORD: "una-frase-larga-y-unica", NEXT_PUBLIC_WHATSAPP_VENTAS: "5500000000" },
      integrations: [ok("sitio"), ok("correo"), ok("facturapi"), ok("skydropx")],
      books: [book("b1")], demoIds: ["seed-1"], mlConnected: true, draftTexts: [],
    });
    expect(checks.every((item) => item.level === "listo")).toBe(true);
  });
});
