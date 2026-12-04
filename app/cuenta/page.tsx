import type { Metadata } from "next";
import CustomerAccountPanel from "@/components/customer-account-panel";
import StoreShell from "@/components/store-shell";
import { getCustomerAccount } from "@/lib/admin-data";
import { getSignedInCustomer } from "@/lib/customer-auth";
import { mercadoPagoBrickConfigured } from "@/lib/mercadopago";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mi cuenta", robots: { index: false } };

export default async function CustomerAccountPage({ searchParams }: { searchParams: Promise<{ error?: string; registro?: string }> }) {
  const [session, params] = await Promise.all([getSignedInCustomer(), searchParams]);
  const account = session ? await getCustomerAccount(session.email) : null;
  return (
    <StoreShell>
      <div className="container-page max-w-4xl py-10 md:py-14">
        <CustomerAccountPanel
          account={account ? { name: account.name, email: account.email, orders: account.orders, completedBooks: account.completedBooks, nextRewardProgress: account.nextRewardProgress, coupons: account.coupons } : null}
          error={params.error}
          startInRegister={params.registro === "1" || params.error === "registro" || params.error === "datos"}
          onlinePayment={mercadoPagoBrickConfigured()}
        />
      </div>
    </StoreShell>
  );
}
