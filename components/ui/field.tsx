"use client";

import { useId } from "react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

export const controlClass =
  "w-full min-h-11 rounded-control border border-line-strong/70 bg-surface px-3.5 text-base text-text placeholder:text-muted/80 transition-[border-color,box-shadow] hover:border-line-strong focus:border-ink focus:shadow-[0_0_0_4px_rgb(29_45_76/0.12)] focus:outline-none aria-invalid:border-danger disabled:bg-paper-2 disabled:text-muted read-only:bg-paper";

type FieldProps = { label: ReactNode; hint?: ReactNode; error?: string; optional?: boolean; className?: string };

/** Etiqueta, ayuda y error ligados al control con aria-describedby. */
function FieldShell({ id, label, hint, error, optional, className, children }: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium text-text">
        {label}
        {optional && <span className="font-normal text-muted"> (opcional)</span>}
      </label>
      {children}
      {hint && !error && <p id={`${id}-hint`} className="text-sm text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} className="text-sm font-medium text-danger">{error}</p>}
    </div>
  );
}

function describedBy(id: string, hint?: ReactNode, error?: string) {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined;
}

export function Input({ label, hint, error, optional, className, id: idProp, ...props }: FieldProps & ComponentProps<"input">) {
  const generated = useId();
  const id = idProp ?? generated;
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} optional={optional} className={className}>
      <input id={id} aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, hint, error)} className={controlClass} {...props} />
    </FieldShell>
  );
}

export function Select({ label, hint, error, optional, className, id: idProp, children, ...props }: FieldProps & ComponentProps<"select">) {
  const generated = useId();
  const id = idProp ?? generated;
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} optional={optional} className={className}>
      <select id={id} aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, hint, error)} className={cn(controlClass, "pr-8")} {...props}>
        {children}
      </select>
    </FieldShell>
  );
}

export function Textarea({ label, hint, error, optional, className, id: idProp, ...props }: FieldProps & ComponentProps<"textarea">) {
  const generated = useId();
  const id = idProp ?? generated;
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} optional={optional} className={className}>
      <textarea id={id} aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, hint, error)} className={cn(controlClass, "py-2.5")} {...props} />
    </FieldShell>
  );
}

export function Checkbox({ label, className, ...props }: { label: ReactNode; className?: string } & Omit<ComponentProps<"input">, "type">) {
  return (
    <label className={cn("flex min-h-11 cursor-pointer items-center gap-3 text-[0.9375rem] text-text", className)}>
      <input type="checkbox" className="size-5 shrink-0 rounded accent-accent" {...props} />
      <span>{label}</span>
    </label>
  );
}
