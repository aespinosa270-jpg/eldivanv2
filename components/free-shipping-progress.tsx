import { Truck } from "lucide-react";
import { formatMXN } from "@/lib/format";
import { freeShippingStatus, type FreeShippingRule } from "@/lib/free-shipping";

/** Barra «Te faltan $X para envío gratis». No muestra nada si la promoción está apagada. */
export default function FreeShippingProgress({ rule, amount }: { rule?: FreeShippingRule; amount: number }) {
  const status = freeShippingStatus(rule, amount);
  if (!status.enabled) return null;
  return (
    <div className="grid gap-1.5 rounded-control bg-paper-2 p-3 text-sm" aria-live="polite">
      <p className="flex items-center gap-2 font-medium text-ink"><Truck size={16} aria-hidden="true" className="shrink-0 text-accent" />
        {status.applies ? "¡Tu pedido tiene envío gratis!" : <>Te faltan <b className="tabular-nums">{formatMXN(status.remaining)}</b> para envío gratis</>}
      </p>
      <div className="h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-label="Avance hacia el envío gratis" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(status.progress * 100)}>
        <div className="h-full rounded-full bg-accent transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${status.progress * 100}%` }} />
      </div>
    </div>
  );
}
