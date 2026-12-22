import { getAdminIdentity } from "@/lib/admin-auth";
import { getAdminSnapshot } from "@/lib/admin-data";
import AdminDashboard from "@/components/admin-dashboard";
import AdminLogin from "@/components/admin-login";

export const dynamic = "force-dynamic";

export default async function AdministrationPage({ searchParams }: { searchParams: Promise<{ error?: string; ml?: string; nuevoIsbn?: string }> }) {
  const identity = await getAdminIdentity();
  const params = await searchParams;
  if (!identity) return <AdminLogin error={params.error} />;
  const snapshot = await getAdminSnapshot();
  return <AdminDashboard viewer={{ name: identity.name, username: identity.role === "owner" ? undefined : identity.username, owner: identity.role === "owner" }} initialBooks={snapshot.books} initialOrders={snapshot.orders} initialCustomers={snapshot.customers} restockRequests={snapshot.restockRequests} initialCoupons={snapshot.coupons} promotionCoupons={snapshot.promotionCoupons} siteSettings={snapshot.siteSettings} posts={snapshot.posts} initialSubscribers={snapshot.subscribers} initialCampaigns={snapshot.campaigns} initialCarts={snapshot.carts} reviews={snapshot.reviews || []} testimonials={snapshot.testimonials || []} mlFlag={params.ml} newIsbn={params.nuevoIsbn?.replace(/[^0-9Xx-]/g, "").slice(0, 17) || undefined} />;
}

