import { describe, expect, it } from "vitest";
import { normalizePhone, validateAddress, validateFiscalFields } from "@/lib/checkout-validation";
import { validateFiscal } from "@/lib/fiscal";

const address = { name: "", phone: "55 1234 5678", street: "Calle 1", neighborhood: "Centro", city: "CDMX", state: "Ciudad de México", postalCode: "06000", references: "" };
const fiscal = { rfc: "XAXX010101000", legalName: "Público en general", taxSystem: "616", postalCode: "06000", cfdiUse: "S01" };

describe("checkout validation", () => {
  it("accepts a complete address and uses the account name as fallback", () => {
    expect(validateAddress(address, "Ana")).toEqual({});
    expect(validateAddress(address, "").name).toBeDefined();
  });

  it("reports each invalid field", () => {
    const errors = validateAddress({ ...address, phone: "123", postalCode: "6000", state: "", street: "" }, "Ana");
    expect(Object.keys(errors).sort()).toEqual(["phone", "postalCode", "state", "street"]);
  });

  it("normalizes Mexican phone numbers like the server", () => {
    expect(normalizePhone("+52 55 1234 5678")).toBe("5512345678");
    expect(normalizePhone("(55) 1234-5678")).toBe("5512345678");
  });

  it("agrees with the server on fiscal data", () => {
    expect(validateFiscalFields(fiscal)).toEqual({});
    expect(validateFiscal(fiscal).ok).toBe(true);
    const bad = { ...fiscal, rfc: "ABC", taxSystem: "000" };
    expect(Object.keys(validateFiscalFields(bad)).sort()).toEqual(["rfc", "taxSystem"]);
    expect(validateFiscal(bad).ok).toBe(false);
  });
});

import { customerOrderStatus, orderProgress } from "@/lib/order-status";
describe("customer order status", () => {
  it("maps internal states to customer wording", () => {
    expect(customerOrderStatus({ status: "Pendiente", paymentStatus: "Pendiente", tracking: "" }).label).toBe("Pendiente de pago");
    expect(customerOrderStatus({ status: "Procesando", paymentStatus: "Pagado", tracking: "" }).key).toBe("paid");
    expect(customerOrderStatus({ status: "Enviado", paymentStatus: "Pagado", tracking: "123" }).label).toBe("En camino");
    expect(customerOrderStatus({ status: "Cancelado", paymentStatus: "Pendiente", tracking: "" }).key).toBe("cancelled");
    expect(customerOrderStatus({ status: "Entregado", paymentStatus: "Reembolsado", tracking: "" }).key).toBe("refunded");
    expect(orderProgress("shipped")).toBe(2);
  });
});
