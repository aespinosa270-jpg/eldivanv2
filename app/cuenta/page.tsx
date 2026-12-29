import type { Metadata } from "next";
import Link from "next/link";
import CustomerAccountPanel from "@/components/customer-account-panel";
import StoreShell from "@/components/store-shell";
import { getBooksByIds, getCustomerAccount, getReviewableBooks } from "@/lib/admin-data";
import { getSignedInCustomer } from "@/lib/customer-auth";
import { mercadoPagoBrickConfigured } from "@/lib/mercadopago";
import { readReturnPath } from "@/lib/return-path";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mi cuenta", robots: { index: false } };

export default async function CustomerAccountPage({ searchParams }: { searchParams: Promise<{ error?: string; registro?: string; volver?: string }> }) {
  const [session, params] = await Promise.all([getSignedInCustomer(), searchParams]);
  const account = session ? await getCustomerAccount(session.email) : null;
  // Libros recibidos que aún no tienen reseña publicada: invitación a opinar.
  const toReview = session ? (await getReviewableBooks(session.email)).filter((entry) => entry.review?.status !== "aprobada") : [];
  const reviewBooks = toReview.length ? await getBooksByIds(toReview.map((entry) => entry.bookId)) : [];
  return (
    <StoreShell>
      <div className="container-page max-w-4xl py-10 md:py-14">
        <CustomerAccountPanel
          account={account ? { name: account.name, email: account.email, orders: account.orders, completedBooks: account.completedBooks, nextRewardProgress: account.nextRewardProgress, coupons: account.coupons } : null}
          error={params.error}
          startInRegister={params.registro === "1" || params.error === "registro" || params.error === "datos"}
          onlinePayment={mercadoPagoBrickConfigured()}
          back={readReturnPath(params.volver)}
        />
        {reviewBooks.length > 0 && (
          <section aria-labelledby="por-resenar" className="mt-10 rounded-card border border-line bg-surface p-6">
            <h2 id="por-resenar" className="text-heading">¿Qué te parecieron?</h2>
            <p className="mt-1 text-muted">Tu opinión ayuda a otros lectores y llevará la etiqueta «Compra verificada».</p>
            <ul className="mt-4 grid gap-2">
              {reviewBooks.map((book) => {
                const entry = toReview.find((item) => item.bookId === book.id);
                return <li key={book.id}><Link href={`/libro/${book.slug}#resenas`} className="flex min-h-11 items-center justify-between gap-3 rounded-control border border-line px-4 py-2 hover:border-ink"><span className="text-ink">{book.title}</span><span className="shrink-0 text-sm text-accent">{entry?.review?.status === "pendiente" ? "En revisión · editar" : "Escribir reseña"} →</span></Link></li>;
              })}
            </ul>
          </section>
        )}
      </div>
    </StoreShell>
  );
}
