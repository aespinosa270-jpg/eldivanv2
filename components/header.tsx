import Image from "next/image";
import Link from "next/link";
import { UserRound } from "lucide-react";
import CartButton from "@/components/cart-button";
import HeaderSearch from "@/components/header-search";
import MobileMenu from "@/components/mobile-menu";
import NavMenu from "@/components/nav-menu";
import { aboutLinks, helpLink, navigation } from "@/lib/navigation";
import { socialLinks } from "@/lib/store-info";

export default function Header() {
  return (
    <header data-on-ink className="sticky top-0 z-50 bg-ink/95 text-on-ink shadow-[0_1px_0_rgb(255_255_255/0.06),0_10px_30px_-12px_rgb(19_32_58/0.5)] backdrop-blur-md">
      <div className="container-page flex min-h-16 items-center gap-3 py-2 md:min-h-[4.5rem] md:gap-6">
        <MobileMenu social={socialLinks()} />

        <Link href="/" className="shrink-0 rounded-control" aria-label="El Diván, Mundo Psicoanalítico. Ir al inicio">
          <Image src="/logo-el-divan.png" alt="" width={2172} height={724} sizes="(min-width: 768px) 156px, 120px" loading="eager" fetchPriority="high" className="h-10 w-auto md:h-[3.25rem]" />
        </Link>

        <div className="hidden min-w-0 flex-1 md:block">
          <HeaderSearch />
        </div>

        <nav aria-label="Cuenta y carrito" className="ml-auto flex items-center gap-1">
          <Link href="/cuenta" className="flex min-h-11 items-center gap-2 rounded-full px-2.5 text-sm font-medium transition-colors hover:bg-white/10 sm:px-3.5">
            <UserRound size={20} aria-hidden="true" />
            <span className="sr-only lg:not-sr-only">Mi cuenta</span>
          </Link>
          <CartButton />
        </nav>
      </div>

      <div className="container-page pb-3 md:hidden">
        <HeaderSearch compact />
      </div>

      <div className="hidden border-t border-white/[0.07] bg-ink-3/90 xl:block">
        <nav aria-label="Principal" className="container-page flex min-h-11 items-center gap-1">
          {navigation.map((item) =>
            "groups" in item ? (
              <NavMenu key={item.label} label={item.label} groups={item.groups} allHref={item.showAll ? item.href : undefined} />
            ) : (
              <Link key={item.label} href={item.href} className="relative flex min-h-11 items-center whitespace-nowrap rounded-control px-3 text-sm font-medium text-on-ink-muted transition-colors after:absolute after:inset-x-3 after:bottom-2 after:h-px after:origin-left after:scale-x-0 after:bg-sand after:transition-transform after:duration-300 hover:text-on-ink hover:after:scale-x-100">
                {item.label}
              </Link>
            ),
          )}
          <span className="ml-auto" />
          {[...aboutLinks, { label: "Ayuda", href: helpLink.href }].map((link) => (
            <Link key={link.href} href={link.href} className="flex min-h-11 items-center whitespace-nowrap rounded-control px-2.5 text-sm text-on-ink-muted hover:text-on-ink">{link.label}</Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
