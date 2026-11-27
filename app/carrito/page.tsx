import StoreShell from "@/components/store-shell";
import CartPage from "@/components/cart-page";
import { getCatalogBooks } from "@/lib/admin-data";
import { getSignedInCustomer } from "@/lib/customer-auth";

export const dynamic = "force-dynamic";
export default async function CartRoute() {
  const [books, customer] = await Promise.all([getCatalogBooks(), getSignedInCustomer()]);
  return <><StoreShell className="flex-1 min-h-[70vh] bg-[#F7F3EC] py-8"><div className="page-shell"><CartPage books={books} customer={customer ? { name: customer.name, email: customer.email } : null}/></div></StoreShell></>;
}
