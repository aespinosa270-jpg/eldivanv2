"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronDown, Menu } from "lucide-react";
import SocialButtons from "@/components/social-icons";
import { Drawer } from "@/components/ui/drawer";
import { aboutLinks, exploreLinks, topicGroups, type NavLink } from "@/lib/navigation";
import type { SocialLink } from "@/lib/store-info";

const itemClass = "flex min-h-12 items-center rounded-control px-3 text-base font-medium text-ink transition-colors hover:bg-paper-2";
const headingClass = "px-3 pt-4 pb-1 font-sans text-xs font-semibold uppercase tracking-[0.14em] text-muted";

/** Menú de celular y tableta: las mismas secciones que el escritorio, más «Explorar» del pie de página. */
export default function MobileMenu({ social = [] }: { social?: SocialLink[] }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const links = (items: NavLink[]) => (
    <ul className="grid">
      {items.map((link) => <li key={link.href}><Link href={link.href} onClick={close} className={itemClass}>{link.label}</Link></li>)}
    </ul>
  );
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Abrir menú" aria-haspopup="dialog" aria-expanded={open} className="-ml-2 grid size-11 place-items-center rounded-full transition-colors hover:bg-white/10 xl:hidden">
        <Menu size={22} aria-hidden="true" />
      </button>
      <Drawer open={open} onClose={close} title="Menú" side="left">
        <nav aria-label="Principal" className="grid p-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <h3 className={`${headingClass} pt-1`}>Explorar</h3>
          {links(exploreLinks)}

          <h3 className={headingClass}>Por tema</h3>
          <div className="grid">
            {topicGroups.map((item) => (
              <details key={item.label} className="group rounded-control">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between rounded-control px-3 text-base font-medium text-ink transition-colors hover:bg-paper-2 [&::-webkit-details-marker]:hidden">
                  {item.label}
                  <ChevronDown size={18} aria-hidden="true" className="transition-transform group-open:rotate-180" />
                </summary>
                <ul className="mb-2 ml-3 grid border-l border-line pl-2">
                  {item.groups.flatMap((group) => group.links).map((link) => (
                    <li key={link.href}>
                      <Link href={link.href} onClick={close} className="flex min-h-11 items-center rounded-control px-3 text-[0.9375rem] text-text transition-colors hover:bg-paper-2">{link.label}</Link>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>

          <h3 className={headingClass}>El Diván</h3>
          {links([...aboutLinks, { label: "Ayuda, envíos y devoluciones", href: "/ayuda" }, { label: "Mi cuenta y pedidos", href: "/cuenta" }])}

          {social.length > 0 && <SocialButtons links={social} className="mt-4 px-3" />}
        </nav>
      </Drawer>
    </>
  );
}
