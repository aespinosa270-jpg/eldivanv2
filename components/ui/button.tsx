import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "accent" | "secondary" | "ghost" | "on-ink";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "bg-ink text-on-ink shadow-[0_1px_0_rgb(255_255_255/0.12)_inset,0_6px_14px_-6px_rgb(19_32_58/0.55)] hover:-translate-y-px hover:bg-ink-2 hover:shadow-[0_1px_0_rgb(255_255_255/0.12)_inset,0_10px_20px_-8px_rgb(19_32_58/0.6)] disabled:bg-ink/50 disabled:shadow-none",
  accent: "bg-accent text-white shadow-[0_1px_0_rgb(255_255_255/0.14)_inset,0_6px_14px_-6px_rgb(158_47_29/0.6)] hover:-translate-y-px hover:bg-accent-strong disabled:bg-accent/50 disabled:shadow-none",
  secondary: "border border-line-strong/70 bg-surface text-ink hover:-translate-y-px hover:border-ink hover:shadow-card disabled:opacity-50",
  ghost: "text-ink hover:bg-paper-2 disabled:opacity-50",
  "on-ink": "bg-sand text-ink hover:-translate-y-px hover:bg-paper disabled:opacity-60",
};

// Todos los tamaños respetan el mínimo táctil de 44px salvo "sm", que se usa solo junto a otros controles grandes.
const sizes: Record<Size, string> = {
  sm: "min-h-9 px-3 text-sm gap-1.5",
  md: "min-h-11 px-5 text-[0.9375rem] gap-2",
  lg: "min-h-12 px-6 text-base gap-2",
};

export function buttonClass({ variant = "primary", size = "md", full = false, className }: { variant?: Variant; size?: Size; full?: boolean; className?: string } = {}) {
  return cn(
    "inline-flex select-none items-center justify-center rounded-control font-semibold transition-[transform,box-shadow,background-color,border-color,color] duration-200 ease-out-soft active:translate-y-0 active:scale-[0.98] motion-reduce:transform-none",
    variants[variant],
    sizes[size],
    full && "w-full",
    className,
  );
}

type Common = { variant?: Variant; size?: Size; full?: boolean; className?: string; children: ReactNode };

export function Button({ variant, size, full, className, type = "button", ...props }: Common & ComponentProps<"button">) {
  return <button type={type} className={buttonClass({ variant, size, full, className })} {...props} />;
}

export function ButtonLink({ variant, size, full, className, ...props }: Common & ComponentProps<typeof Link>) {
  return <Link className={buttonClass({ variant, size, full, className })} {...props} />;
}
