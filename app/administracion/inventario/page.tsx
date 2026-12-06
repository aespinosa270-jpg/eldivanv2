import type { Metadata, Viewport } from "next";
import AdminLogin from "@/components/admin-login";
import InventoryApp from "@/components/inventory/inventory-app";
import { hasAdminSession } from "@/lib/admin-auth";
import { listCongresses } from "@/lib/admin-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Inventario",
  robots: { index: false, follow: false },
  // Solo esta pantalla se puede instalar como app (Chrome → «Agregar a pantalla principal»).
  manifest: "/inventario.webmanifest",
  appleWebApp: { capable: true, title: "Inventario El Diván", statusBarStyle: "black-translucent" },
};
export const viewport: Viewport = { themeColor: "#1d2d4c", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!(await hasAdminSession())) return <AdminLogin error={(await searchParams).error} next="/administracion/inventario" />;
  const congresses = await listCongresses().catch((error) => { console.error("[inventario] congresos:", error); return []; });
  return <InventoryApp initialCongresses={congresses} databaseReady={Boolean(process.env.DATABASE_URL)} />;
}
