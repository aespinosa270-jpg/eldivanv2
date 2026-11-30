import Link from "next/link";
import { FileText, RotateCcw, ShieldCheck, Truck } from "lucide-react";
import { cn } from "@/lib/cn";

const items = [
  { icon: ShieldCheck, title: "Pago seguro", text: "Pagas en Mercado Pago; nunca vemos los datos de tu tarjeta.", href: "/ayuda#pagos" },
  { icon: Truck, title: "Envíos a todo México", text: "Costo según tu código postal y guía de rastreo en tu cuenta.", href: "/ayuda#envios" },
  { icon: FileText, title: "Facturación CFDI", text: "Solicítala al comprar con tus datos fiscales.", href: "/ayuda#facturacion" },
  { icon: RotateCcw, title: "Devoluciones", text: "Reporta cualquier problema con tu número de pedido.", href: "/ayuda#devoluciones" },
];

/** Garantías de compra. `compact` las muestra en lista vertical (carrito, ficha de libro). */
export default function TrustStrip({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <ul className={cn(compact ? "grid gap-3" : "grid gap-5 sm:grid-cols-2 lg:grid-cols-4", className)}>
      {items.map(({ icon: Icon, title, text, href }) => (
        <li key={title}>
          <Link href={href} className="group flex items-start gap-3 rounded-control">
            <span aria-hidden="true" className={cn("grid shrink-0 place-items-center rounded-full bg-accent-soft text-accent-strong transition-colors group-hover:bg-accent group-hover:text-white", compact ? "size-8" : "size-11")}><Icon size={compact ? 16 : 20} /></span>
            <span className="grid gap-0.5">
              <span className={cn("font-semibold text-ink group-hover:underline", compact ? "text-sm" : "text-[0.9375rem]")}>{title}</span>
              <span className="text-sm text-muted">{text}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
