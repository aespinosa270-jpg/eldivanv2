import type { Metadata } from "next";
import CartPage from "@/components/cart-page";
import StoreShell from "@/components/store-shell";
import { getCatalogBooks, getSiteSettings } from "@/lib/admin-data";
import { getSignedInCustomer } from "@/lib/customer-auth";
import { mercadoPagoBrickConfigured } from "@/lib/mercadopago";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Carrito y pago", robots: { index: false } };

export default async function CartRoute() {
  const [books, customer, settings] = await Promise.all([getCatalogBooks(), getSignedInCustomer(), getSiteSettings()]);
  return (
    <StoreShell>
      <div className="container-page py-8 md:py-12">
        <CartPage books={books} customer={customer ? { name: customer.name, email: customer.email } : null} onlinePayment={mercadoPagoBrickConfigured()} freeShipping={settings.shipping} />
      </div>
    </StoreShell>
  );
}
