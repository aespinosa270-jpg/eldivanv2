import { beforeEach, describe, expect, it, vi } from "vitest";

const state: { customer: { email: string; name: string } | null; order: Record<string, unknown> | null } = { customer: null, order: null };
const downloadInvoice = vi.fn(async () => new Response("%PDF", { headers: { "content-type": "application/pdf" } }));
vi.mock("@/lib/customer-auth", () => ({ getSignedInCustomer: async () => state.customer }));
vi.mock("@/lib/admin-data", () => ({ getOrderById: async () => state.order }));
vi.mock("@/lib/invoicing", () => ({ downloadInvoice: (...args: unknown[]) => downloadInvoice(...(args as [])) }));
vi.mock("@/lib/security", () => ({ isRateLimited: async () => false }));

const get = async (query: string) => {
  const { GET } = await import("@/app/api/account/orders/invoice/route");
  return GET(new Request(`http://localhost/api/account/orders/invoice?${query}`));
};
const order = { id: "ED-1", email: "ana@example.com", invoice: { provider: "facturapi", invoiceId: "inv_1", createdAt: "2026-01-01" } };

describe("GET /api/account/orders/invoice", () => {
  beforeEach(() => { downloadInvoice.mockClear(); state.customer = { email: "ana@example.com", name: "Ana" }; state.order = order; });

  it("requires a session", async () => {
    state.customer = null;
    expect((await get("id=ED-1&format=pdf")).status).toBe(401);
  });

  it("only serves the customer's own invoiced orders", async () => {
    state.order = { ...order, email: "otra@example.com" };
    expect((await get("id=ED-1&format=pdf")).status).toBe(404);
    state.order = { ...order, invoice: undefined };
    expect((await get("id=ED-1&format=pdf")).status).toBe(404);
    expect(downloadInvoice).not.toHaveBeenCalled();
  });

  it("rejects unknown formats", async () => {
    expect((await get("id=ED-1&format=zip")).status).toBe(400);
  });

  it("streams the file as an attachment", async () => {
    const response = await get("id=ED-1&format=pdf");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toContain("factura-ED-1.pdf");
    expect(downloadInvoice).toHaveBeenCalledWith("inv_1", "pdf");
  });
});
