"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, FileDown, LogOut, Package, ShoppingBag, TicketPercent, Truck } from "lucide-react";
import { useCart } from "@/components/cart-provider";
import { PayOrderButton } from "@/components/order-actions";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import type { AdminOrder, RewardCoupon } from "@/lib/admin-data";
import { formatDate, formatMXN } from "@/lib/format";
import { customerOrderStatus } from "@/lib/order-status";

type Account = { name: string; email: string; orders: AdminOrder[]; completedBooks: number; nextRewardProgress: number; coupons: RewardCoupon[] };

const messages: Record<string, { text: string; tone: "error" | "ok" }> = {
  datos: { text: "Revisa tus datos. La contraseña debe tener al menos 12 caracteres.", tone: "error" },
  registro: { text: "No pudimos crear la cuenta. Tal vez ese correo ya está registrado: intenta iniciar sesión.", tone: "error" },
  acceso: { text: "El correo o la contraseña no coinciden.", tone: "error" },
  limite: { text: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.", tone: "error" },
  restablecida: { text: "Tu contraseña se actualizó. Ya puedes iniciar sesión.", tone: "ok" },
  enviado: { text: "Si el correo está registrado, recibirás un enlace para restablecer tu contraseña.", tone: "ok" },
};

export default function CustomerAccountPanel({ account, error, startInRegister = false, onlinePayment, back }: { account: Account | null; error?: string; startInRegister?: boolean; onlinePayment: boolean; /** Ficha a la que se regresa después de entrar. */ back?: string }) {
  const [register, setRegister] = useState(startInRegister);
  const cart = useCart();
  const message = error ? messages[error] : undefined;

  if (account) {
    const pending = account.orders.filter((order) => customerOrderStatus(order).key === "awaiting-payment");
    return (
      <div className="grid gap-8">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
          <div>
            <p className="eyebrow">Mi cuenta</p>
            <h1 className="mt-1 text-title">Hola, {account.name.split(" ")[0]}</h1>
            <p className="mt-1 text-muted">{account.email}</p>
          </div>
          <form action="/api/account/logout" method="post"><Button type="submit" variant="secondary"><LogOut size={17} aria-hidden="true" /> Cerrar sesión</Button></form>
        </header>

        {cart.count > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-ink/30 bg-surface p-5">
            <p className="flex items-center gap-3 text-text"><ShoppingBag size={20} aria-hidden="true" className="text-accent" /> Tienes {cart.count} {cart.count === 1 ? "libro" : "libros"} en tu carrito.</p>
            <ButtonLink href="/carrito" variant="accent">Continuar con tu compra <ArrowRight size={17} aria-hidden="true" /></ButtonLink>
          </div>
        )}

        <section aria-labelledby="pedidos">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="pedidos" className="text-heading">Mis pedidos</h2>
            {pending.length > 0 && <p className="text-sm text-warning">{pending.length === 1 ? "Tienes 1 pedido pendiente de pago." : `Tienes ${pending.length} pedidos pendientes de pago.`}</p>}
          </div>
          {account.orders.length ? (
            <ul className="mt-4 grid gap-3">
              {account.orders.map((order) => <li key={order.id}><OrderSummaryCard order={order} onlinePayment={onlinePayment} /></li>)}
            </ul>
          ) : (
            <div className="mt-4 grid justify-items-start gap-3 rounded-card border border-dashed border-line-strong p-6">
              <Package size={24} aria-hidden="true" className="text-muted" />
              <p className="text-text">Aún no tienes pedidos. Cuando compres, aquí verás su estado, la guía de rastreo y tu factura.</p>
              <ButtonLink href="/catalogo" variant="secondary">Explorar el catálogo</ButtonLink>
            </div>
          )}
        </section>

        <section aria-labelledby="lealtad" className="grid gap-4 md:grid-cols-[1fr_1fr]">
          <div className="rounded-card border border-line bg-surface p-5">
            <h2 id="lealtad" className="flex items-center gap-2 font-sans text-base font-semibold tracking-normal"><TicketPercent size={19} aria-hidden="true" className="text-accent" /> Programa de lealtad</h2>
            <p className="mt-2 text-sm text-muted">Por cada cinco libros pagados y entregados te regalamos un cupón de 10 %.</p>
            <div className="mt-4">
              <div role="progressbar" aria-valuemin={0} aria-valuemax={5} aria-valuenow={account.nextRewardProgress} aria-label="Libros para tu siguiente cupón" className="h-2 overflow-hidden rounded-full bg-paper-2">
                <div className="h-full rounded-full bg-success" style={{ width: `${account.nextRewardProgress * 20}%` }} />
              </div>
              <p className="mt-2 text-sm text-text">{account.nextRewardProgress} de 5 libros para tu siguiente cupón</p>
            </div>
          </div>
          <div className="rounded-card border border-line bg-surface p-5">
            <h2 className="font-sans text-base font-semibold tracking-normal">Mis cupones</h2>
            {account.coupons.length ? (
              <ul className="mt-3 grid gap-2">
                {account.coupons.map((coupon) => (
                  <li key={coupon.id} className="flex items-center justify-between gap-3 rounded-control border border-dashed border-line-strong px-3 py-2">
                    <span><span className="font-mono font-semibold tracking-wider text-ink">{coupon.code}</span><span className="block text-sm text-muted">{coupon.percent} % de descuento</span></span>
                    <Badge tone={coupon.used ? "neutral" : coupon.reservedOrderId ? "warning" : "success"}>{coupon.used ? "Canjeado" : coupon.reservedOrderId ? "En un pedido" : "Disponible"}</Badge>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-sm text-muted">Tus cupones aparecerán aquí.</p>}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="mx-auto grid w-full max-w-md gap-6">
      <div>
        <p className="eyebrow">Mi cuenta</p>
        <h1 className="mt-1 text-title">{register ? "Crea tu cuenta" : "Inicia sesión"}</h1>
        <p className="mt-2 text-text">{register ? "Con tu cuenta compras más rápido, sigues tus envíos, descargas tus facturas y acumulas cupones." : "Consulta tus pedidos, sigue tus envíos y descarga tus facturas."}</p>
      </div>
      {back && <p className="rounded-control bg-paper-2 p-3 text-sm text-text">Después de entrar volverás al libro para calificar, reseñar o comentar.</p>}
      {cart.count > 0 && <p className="rounded-control bg-paper-2 p-3 text-sm text-text">Tienes {cart.count} {cart.count === 1 ? "libro" : "libros"} en tu carrito. Después de entrar podrás terminar tu compra.</p>}
      {message && <p role={message.tone === "error" ? "alert" : "status"} className={message.tone === "error" ? "rounded-control bg-danger-soft p-3 text-sm font-medium text-danger" : "rounded-control bg-success-soft p-3 text-sm font-medium text-success"}>{message.text}</p>}
      <form key={register ? "registro" : "acceso"} action={register ? "/api/account/register" : "/api/account/login"} method="post" className="grid gap-4 rounded-card border border-line bg-surface p-5 sm:p-6">
        {back && <input type="hidden" name="volver" value={back} />}
        {register && <Input label="Nombre completo" name="name" required minLength={2} maxLength={100} autoComplete="name" />}
        <Input label="Correo electrónico" name="email" type="email" required maxLength={254} autoComplete="email" inputMode="email" />
        <Input label="Contraseña" name="password" type="password" required minLength={register ? 12 : 1} maxLength={200} autoComplete={register ? "new-password" : "current-password"} hint={register ? "Usa al menos 12 caracteres. Una frase corta es fácil de recordar." : undefined} />
        <Button type="submit" size="lg" full>{register ? "Crear mi cuenta" : "Iniciar sesión"}</Button>
        {!register && <Link href="/cuenta/recuperar" className="inline-flex min-h-11 items-center justify-self-center text-sm font-medium text-accent hover:underline">¿Olvidaste tu contraseña?</Link>}
      </form>
      <p className="text-center text-text">
        {register ? "¿Ya tienes cuenta?" : "¿Es tu primera compra?"}{" "}
        <button type="button" onClick={() => setRegister(!register)} className="min-h-11 font-semibold text-accent underline-offset-2 hover:underline">{register ? "Inicia sesión" : "Crea una cuenta"}</button>
      </p>
    </div>
  );
}

function OrderSummaryCard({ order, onlinePayment }: { order: AdminOrder; onlinePayment: boolean }) {
  const status = customerOrderStatus(order);
  const items = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const href = `/pedido/${encodeURIComponent(order.id)}`;
  return (
    <article className="grid gap-4 rounded-card border border-line bg-surface p-5 sm:grid-cols-[1fr_auto] sm:items-start">
      <div className="grid gap-1.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <h3 className="font-sans text-base font-semibold tracking-normal"><Link href={href} className="hover:underline">Pedido {order.id}</Link></h3>
          <Badge tone={status.tone} dot>{status.label}</Badge>
        </div>
        <p className="text-sm text-muted">{formatDate(order.date)} · {items} {items === 1 ? "libro" : "libros"} · {formatMXN(order.total)}</p>
        <p className="line-clamp-1 text-sm text-text">{order.items.map((item) => item.title).join(", ")}</p>
        <p className="text-sm text-muted">{status.description}</p>
      </div>
      <div className="flex flex-wrap gap-2 sm:justify-end">
        {status.key === "awaiting-payment" && onlinePayment && <PayOrderButton orderId={order.id} />}
        {order.shipment?.trackingUrl && <a href={order.shipment.trackingUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-control border border-line-strong px-4 text-sm font-semibold text-ink hover:border-ink"><Truck size={16} aria-hidden="true" /> Rastrear<span className="sr-only"> pedido {order.id} (se abre en otra pestaña)</span></a>}
        {order.invoice && <a href={`/api/account/orders/invoice?id=${encodeURIComponent(order.id)}&format=pdf`} className="inline-flex min-h-11 items-center gap-2 rounded-control border border-line-strong px-4 text-sm font-semibold text-ink hover:border-ink"><FileDown size={16} aria-hidden="true" /> Factura<span className="sr-only"> PDF del pedido {order.id}</span></a>}
        <ButtonLink href={href} variant="ghost">Ver detalle<span className="sr-only"> del pedido {order.id}</span></ButtonLink>
      </div>
    </article>
  );
}
