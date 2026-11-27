import Image from "next/image";
import Link from "next/link";
import { UserRound } from "lucide-react";
import CartButton from "@/components/cart-button";
import HeaderSearch from "@/components/header-search";
import MobileMenu from "@/components/mobile-menu";
import NavMenu from "@/components/nav-menu";
import { navigation } from "@/lib/navigation";

export default function Header() {
  return (
    <header data-on-ink className="sticky top-0 z-50 bg-ink text-on-ink shadow-[0_1px_0_rgb(255_255_255/0.06)]">
      <div className="container-page flex min-h-16 items-center gap-3 py-2 md:min-h-[4.5rem] md:gap-6">
        <MobileMenu />

        <Link href="/" className="shrink-0 rounded-control" aria-label="El Diván, Mundo Psicoanalítico. Ir al inicio">
          <Image src="/logo-el-divan.png" alt="" width={2172} height={724} sizes="(min-width: 768px) 156px, 120px" loading="eager" fetchPriority="high" className="h-10 w-auto md:h-[3.25rem]" />
        </Link>

        <div className="hidden min-w-0 flex-1 md:block">
          <HeaderSearch />
        </div>

        <nav aria-label="Cuenta y carrito" className="ml-auto flex items-center gap-1">
          <Link href="/cuenta" className="flex min-h-11 items-center gap-2 rounded-control px-2.5 text-sm font-medium hover:bg-white/10 sm:px-3">
            <UserRound size={20} aria-hidden="true" />
            <span className="sr-only lg:not-sr-only">Mi cuenta</span>
          </Link>
          <CartButton />
        </nav>
      </div>

      <div className="container-page pb-3 md:hidden">
        <HeaderSearch compact />
      </div>

      <div className="hidden border-t border-white/10 bg-ink-3 lg:block">
        <nav aria-label="Principal" className="container-page flex min-h-11 items-center gap-1">
          {navigation.map((item) =>
            "groups" in item ? (
              <NavMenu key={item.label} label={item.label} groups={item.groups} allHref={item.href} />
            ) : (
              <Link key={item.label} href={item.href} className="flex min-h-11 items-center whitespace-nowrap rounded-control px-3 text-sm font-medium text-on-ink-muted transition-colors hover:text-on-ink">
                {item.label}
              </Link>
            ),
          )}
          <Link href="/ayuda" className="ml-auto flex min-h-11 items-center whitespace-nowrap rounded-control px-3 text-sm text-on-ink-muted hover:text-on-ink">
            Ayuda y envíos
          </Link>
        </nav>
      </div>
    </header>
  );
}
