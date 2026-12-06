import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { SiteSettings } from "@/lib/admin-data";

// Las paletas que se eligen en la administración; todas cumplen contraste AA.
const palettes = {
  navy: { background: "#13203a", color: "#ffffff", accent: "#d8c9b3", muted: "#c9d0db" },
  beige: { background: "#d8c9b3", color: "#1d2d4c", accent: "#1d2d4c", muted: "#3b4659" },
  olive: { background: "#55613f", color: "#ffffff", accent: "#eee6da", muted: "#e6e9df" },
  // Rojo del diván del logotipo; texto blanco con contraste 7.4:1.
  rojo: { background: "#9e2f1d", color: "#ffffff", accent: "#f3e6d3", muted: "#f6ddd4" },
};

export default function PromotionBanner({ promotion }: { promotion: SiteSettings["promotion"] }) {
  if (!promotion.enabled) return null;
  const colors = palettes[promotion.palette];
  return (
    <aside aria-label="Promoción" style={{ backgroundColor: colors.background, color: colors.color }}>
      <div className="container-page flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <div className="grid gap-0.5">
          {promotion.eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.14em]" style={{ color: colors.accent }}>{promotion.eyebrow}</p>}
          <p className="font-serif text-xl leading-tight">{promotion.title}</p>
          {promotion.description && <p className="text-sm" style={{ color: colors.muted }}>{promotion.description}</p>}
        </div>
        {promotion.href && promotion.buttonLabel && (
          <Link href={promotion.href} className="inline-flex min-h-11 w-fit shrink-0 items-center gap-2 rounded-control px-4 text-sm font-semibold" style={{ color: colors.background, backgroundColor: colors.accent }}>
            {promotion.buttonLabel}<ArrowRight size={16} aria-hidden="true" />
          </Link>
        )}
      </div>
    </aside>
  );
}
