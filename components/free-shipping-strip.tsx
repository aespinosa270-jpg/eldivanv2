import { getSiteSettings } from "@/lib/admin-data";
import { formatMXN } from "@/lib/format";

/** Franja superior «Envío gratis desde $500». Sale de Administración → Promociones; apagada no ocupa espacio. */
export default async function FreeShippingStrip() {
  const rule = (await getSiteSettings().catch(() => null))?.shipping;
  if (!rule?.freeEnabled || !(rule.freeThreshold > 0)) return null;
  return (
    <p className="bg-ink-3 px-4 py-2 text-center text-sm font-medium text-on-ink">
      Envío gratis en compras desde {formatMXN(rule.freeThreshold).replace(/\.00(?= MXN)/, "")} a todo México
    </p>
  );
}
