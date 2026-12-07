import type { Metadata, Viewport } from "next";
import { Inter, Newsreader } from "next/font/google";
import "./globals.css";
import "./admin.css";
import { CartProvider } from "@/components/cart-provider";
import CookieConsent from "@/components/cookie-consent";
import CartDrawer from "@/components/cart-drawer";
import { siteUrl } from "@/lib/site";
import { cookieChoiceScript } from "@/lib/cookie-choice";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const newsreader = Newsreader({ subsets: ["latin"], variable: "--font-newsreader", display: "swap", style: ["normal", "italic"] });

const description = "Librería especializada en psicoanálisis, clínica y pensamiento contemporáneo.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: "El Diván | Mundo Psicoanalítico", template: "%s | El Diván" },
  description,
  openGraph: { type: "website", locale: "es_MX", siteName: "El Diván", title: "El Diván | Mundo Psicoanalítico", description },
};

export const viewport: Viewport = { themeColor: "#1d2d4c", colorScheme: "light" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es-MX" suppressHydrationWarning className={`${inter.variable} ${newsreader.variable}`}>
      <body>
        <script dangerouslySetInnerHTML={{ __html: cookieChoiceScript }} />
        <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-control focus:bg-surface focus:px-4 focus:py-3 focus:font-semibold focus:text-ink focus:shadow-raised">
          Saltar al contenido
        </a>
        <CartProvider>{children}<CartDrawer /><CookieConsent /></CartProvider>
      </body>
    </html>
  );
}
