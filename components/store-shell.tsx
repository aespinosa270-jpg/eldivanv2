import type { ReactNode } from "react";
import Footer from "@/components/footer";
import Header from "@/components/header";
import FreeShippingStrip from "@/components/free-shipping-strip";
import WhatsAppButton from "@/components/whatsapp-button";

/** Estructura común de la tienda: encabezado, contenido principal y pie. */
export default function StoreShell({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <FreeShippingStrip />
      <main id="contenido" tabIndex={-1} className={className ?? "flex-1"}>{children}</main>
      <Footer />
      <WhatsAppButton />
    </div>
  );
}
