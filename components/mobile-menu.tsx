"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronDown, Menu } from "lucide-react";
import { Drawer } from "@/components/ui/drawer";
import { navigation } from "@/lib/navigation";

export default function MobileMenu() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Abrir menú" aria-haspopup="dialog" className="-ml-2 grid size-11 place-items-center rounded-full transition-colors hover:bg-white/10 lg:hidden">
        <Menu size={22} aria-hidden="true" />
      </button>
      <Drawer open={open} onClose={close} title="Menú" side="left">
        <nav aria-label="Principal" className="grid gap-1 p-3">
          {navigation.map((item) =>
            "groups" in item ? (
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
            ) : (
              <Link key={item.label} href={item.href} onClick={close} className="flex min-h-12 items-center rounded-control px-3 text-base font-medium text-ink transition-colors hover:bg-paper-2">{item.label}</Link>
            ),
          )}
          <hr className="my-2 border-line" />
          <Link href="/cuenta" onClick={close} className="flex min-h-12 items-center rounded-control px-3 text-base text-text transition-colors hover:bg-paper-2">Mi cuenta y pedidos</Link>
          <Link href="/ayuda" onClick={close} className="flex min-h-12 items-center rounded-control px-3 text-base text-text transition-colors hover:bg-paper-2">Ayuda, envíos y devoluciones</Link>
        </nav>
      </Drawer>
    </>
  );
}
