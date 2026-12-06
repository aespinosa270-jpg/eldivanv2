import { describe, expect, it } from "vitest";
import { BANNER_PALETTES, BANNER_TEMPLATES } from "@/lib/banner-templates";

describe("promotion banner templates", () => {
  const context = { freeThreshold: 500, couponCode: "LECTURA10", couponPercent: 10 };

  it("fit the limits the server enforces, link inside the store and use a known palette", () => {
    for (const template of BANNER_TEMPLATES) {
      const banner = template.build(context)!;
      expect(banner, template.id).toBeTruthy();
      expect(banner.eyebrow.length).toBeLessThanOrEqual(45);
      expect(banner.title.length).toBeLessThanOrEqual(100);
      expect(banner.description.length).toBeLessThanOrEqual(220);
      expect(banner.buttonLabel.length).toBeLessThanOrEqual(30);
      expect(banner.href.startsWith("/") && !banner.href.startsWith("//")).toBe(true);
      expect(BANNER_PALETTES.map((p) => p.value)).toContain(banner.palette);
      expect(JSON.stringify(banner)).not.toMatch(/psicolog|filosof/i);
    }
  });

  it("only offers the free-shipping and coupon templates when they are real", () => {
    const envio = BANNER_TEMPLATES.find((t) => t.id === "envio")!; const cupon = BANNER_TEMPLATES.find((t) => t.id === "cupon")!;
    expect(envio.build({})).toBeNull();
    expect(cupon.build({})).toBeNull();
    expect(envio.build(context)?.title).toBe("Envío gratis desde $500");
    expect(cupon.build(context)?.title).toBe("10% de descuento con el código LECTURA10");
  });
});
