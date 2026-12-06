import { cn } from "@/lib/cn";

type Corner = "top-right" | "top-left" | "bottom-right" | "bottom-left";

const placement: Record<Corner, string> = {
  "top-right": "right-0 top-0",
  "top-left": "left-0 top-0 -scale-x-100",
  "bottom-right": "bottom-0 right-0 -scale-y-100",
  "bottom-left": "bottom-0 left-0 rotate-180",
};

/**
 * Ondas decorativas de esquina (azul marino con una línea dorada), dibujadas en SVG para no cargar imágenes.
 * El contenedor debe tener `position: relative` y `overflow: hidden`.
 * `tone="on-ink"` aclara las ondas para usarlas sobre fondos azul marino.
 */
export default function WaveDecoration({ corner = "top-right", tone = "light", className }: { corner?: Corner; tone?: "light" | "on-ink"; className?: string }) {
  const back = tone === "on-ink" ? "var(--color-ink-glow)" : "var(--color-ink-2)";
  const front = tone === "on-ink" ? "var(--color-ink-2)" : "var(--color-ink)";
  return (
    <svg
      viewBox="0 0 320 220"
      aria-hidden="true"
      focusable="false"
      preserveAspectRatio="xMaxYMin meet"
      className={cn("pointer-events-none absolute h-auto w-40 sm:w-56 lg:w-72", placement[corner], className)}
    >
      <path d="M24 0C78 84 168 62 214 128 250 178 280 208 320 218V0Z" fill={back} opacity={tone === "on-ink" ? 0.55 : 0.18} />
      <path d="M56 0C101 72 186 52 229 113 263 160 286 188 320 198" fill="none" stroke="var(--color-gold)" strokeWidth="2" strokeLinecap="round" />
      <path d="M86 0C124 58 204 40 244 100 272 142 292 166 320 176V0Z" fill={front} />
    </svg>
  );
}
