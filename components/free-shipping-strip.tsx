import { Truck } from "lucide-react";
import { getSiteSettings } from "@/lib/admin-data";
import { formatMXN } from "@/lib/format";

/** Franja bajo el encabezado «Envío gratis desde $500». Sale de Administración → Promociones; apagada no ocupa espacio. */
export default async function FreeShippingStrip() {
  const rule = (await getSiteSettings().catch(() => null))?.shipping;
  if (!rule?.freeEnabled || !(rule.freeThreshold > 0)) return null;
  const amount = formatMXN(rule.freeThreshold).replace(/\.00(?= MXN)/, "");
  return (
    <p className="flex items-center justify-center gap-2 border-b border-line bg-paper-2 px-4 py-2 text-center text-sm font-medium text-ink">
      <Truck size={16} aria-hidden="true" className="shrink-0 text-accent" />
      <span>Envío gratis en compras desde <b className="font-semibold">{amount}</b> <span className="hidden sm:inline">a todo México</span></span>
    </p>
  );
}
