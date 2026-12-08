"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { NavGroup } from "@/lib/navigation";

/** Menú desplegable del encabezado (patrón "disclosure"): Esc o clic fuera lo cierran. */
export default function NavMenu({ label, groups, allHref }: { label: string; groups: NavGroup["groups"]; allHref?: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onPointer); document.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <div ref={root} className="relative" onBlur={(event) => { if (!root.current?.contains(event.relatedTarget as Node)) setOpen(false); }}>
      <button ref={button} type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((value) => !value)} className="flex min-h-11 items-center gap-1 whitespace-nowrap rounded-control px-3 text-sm font-medium text-on-ink-muted transition-colors hover:text-on-ink aria-expanded:text-on-ink">
        {label}
        <ChevronDown size={15} aria-hidden="true" className={open ? "rotate-180 transition-transform" : "transition-transform"} />
      </button>
      {open && (
        <div id={panelId} className="absolute left-0 top-full z-10 mt-1 w-[min(22rem,90vw)] rounded-card border border-line bg-surface p-2 text-text shadow-lift ring-1 ring-ink/5 [animation:rise-in_.16s_ease-out]">
          {groups.map((group, index) => (
            <ul key={index} className="grid">
              {group.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} onClick={() => setOpen(false)} className="flex min-h-11 items-center rounded-control px-3 text-[0.9375rem] transition-colors hover:bg-paper-2 hover:text-accent">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          ))}
          {allHref && <Link href={allHref} onClick={() => setOpen(false)} className="mt-1 flex min-h-11 items-center rounded-control border-t border-line px-3 text-sm font-semibold text-accent hover:bg-paper-2">
            Ver todo el catálogo
          </Link>}
        </div>
      )}
    </div>
  );
}
