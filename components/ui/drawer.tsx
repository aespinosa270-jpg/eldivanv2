"use client";

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import type { ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])';

/**
 * Panel lateral modal: atrapa el foco, cierra con Esc o clic fuera,
 * devuelve el foco al elemento que lo abrió y bloquea el scroll del fondo.
 */
export function Drawer({ open, onClose, title, side = "right", footer, children, className }: { open: boolean; onClose: () => void; title: ReactNode; side?: "left" | "right"; footer?: ReactNode; children: ReactNode; className?: string }) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const { overflow, paddingRight } = document.body.style;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (scrollbar > 0) document.body.style.paddingRight = `${scrollbar}px`;
    const first = panel.current?.querySelector<HTMLElement>("[data-autofocus]") ?? panel.current?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panel.current)?.focus();

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") { event.stopPropagation(); onCloseRef.current(); return; }
      if (event.key !== "Tab" || !panel.current) return;
      const items = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((item) => item.offsetParent !== null);
      if (!items.length) { event.preventDefault(); return; }
      const [firstItem, lastItem] = [items[0], items[items.length - 1]];
      if (event.shiftKey && document.activeElement === firstItem) { event.preventDefault(); lastItem.focus(); }
      else if (!event.shiftKey && document.activeElement === lastItem) { event.preventDefault(); firstItem.focus(); }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
      previous?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  // Se monta en <body>: dentro del encabezado (que usa backdrop-filter) un `fixed` quedaría recortado a la altura del encabezado.
  return createPortal(
    <div className="fixed inset-0 z-[70]">
      <div aria-hidden="true" onClick={onClose} className="absolute inset-0 bg-ink-3/55 backdrop-blur-[2px] [animation:fade-in_.2s_ease-out]" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          "absolute inset-y-0 flex w-[min(26rem,100%)] flex-col bg-paper shadow-raised outline-none",
          side === "right" ? "right-0 [animation:drawer-in-right_.28s_var(--ease-out-soft)]" : "left-0 [animation:drawer-in-left_.28s_var(--ease-out-soft)]",
          className,
        )}
      >
        <div className="flex min-h-16 items-center justify-between gap-4 border-b border-line px-5">
          <h2 id={titleId} className="text-2xl">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="-mr-2 grid size-11 place-items-center rounded-full text-ink transition-colors hover:bg-paper-2">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
        {footer && <div className="border-t border-line bg-surface px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
