import type { Metadata } from "next";
import "./globals.css";
import { CartProvider } from "@/components/cart-provider";
import CookieConsent from "@/components/cookie-consent";
import { siteUrl } from "@/lib/site";

const description = "Librería especializada en psicoanálisis, clínica y pensamiento contemporáneo.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: "El Diván | Mundo Psicoanalítico", template: "%s | El Diván" },
  description,
  openGraph: { type: "website", locale: "es_MX", siteName: "El Diván", title: "El Diván | Mundo Psicoanalítico", description },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body><CartProvider>{children}<CookieConsent /></CartProvider></body>
    </html>
  );
}
