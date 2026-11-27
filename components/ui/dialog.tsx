"use client";

import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";
import { X } from "lucide-react";

/** Modal centrado sobre <dialog> nativo: el navegador atrapa el foco y cierra con Esc. */
export function Dialog({ open, onClose, title, description, children }: { open: boolean; onClose: () => void; title: ReactNode; description?: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) { dialog.showModal(); dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus(); }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onClose={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className="m-auto w-[min(28rem,calc(100%-2rem))] rounded-card bg-surface p-0 text-text shadow-raised backdrop:bg-[rgb(19_32_58/0.55)] open:[animation:rise-in_.2s_ease-out]"
    >
      <div className="p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="text-2xl">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center rounded-control text-ink hover:bg-paper-2">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {description && <p id={descriptionId} className="mt-2 text-muted">{description}</p>}
        <div className="mt-5">{children}</div>
      </div>
    </dialog>
  );
}
