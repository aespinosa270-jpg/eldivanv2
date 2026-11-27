import { cn } from "@/lib/cn";
import { formatMXN } from "@/lib/format";

/** Precio con formato `$1,234.00 MXN`; el sufijo MXN se muestra más discreto. */
export function Price({ amount, className }: { amount: number; className?: string }) {
  const [value] = formatMXN(amount).split(" MXN");
  return (
    <span className={cn("font-semibold tabular-nums text-ink", className)}>
      {value}
      <span className="ml-1 text-[0.7em] font-medium text-muted">MXN</span>
    </span>
  );
}
