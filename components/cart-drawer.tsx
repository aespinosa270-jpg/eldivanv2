"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Minus, Plus, ShieldCheck, ShoppingBag, Trash2, Truck } from "lucide-react";
import { loadCartSummary, type CartSummaryData } from "@/app/actions/cart";
import BookCover from "@/components/book-cover";
import { useCart } from "@/components/cart-provider";
import { ButtonLink, Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Price } from "@/components/ui/price";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMXN } from "@/lib/format";

export default function CartDrawer() {
  const cart = useCart();
  const { drawerOpen, closeDrawer } = cart;
  const ids = cart.lines.map((line) => line.bookId).sort().join(",");
  const [data, setData] = useState<{ key: string; summary: CartSummaryData } | null>(null);
  const [failedKey, setFailedKey] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!drawerOpen || !ids || data?.key === ids) return;
    let cancelled = false;
    loadCartSummary(ids.split(","))
      .then((summary) => { if (!cancelled) { setData({ key: ids, summary }); setFailedKey(""); } })
      .catch(() => { if (!cancelled) setFailedKey(ids); });
    return () => { cancelled = true; };
  }, [drawerOpen, ids, data?.key, attempt]);

  const summary = data?.summary;
  const lines = useMemo(() => cart.lines.flatMap((line) => {
    const book = summary?.books.find((item) => item.id === line.bookId);
    return book ? [{ ...line, book }] : [];
  }), [cart.lines, summary]);
  const subtotal = lines.reduce((sum, line) => sum + line.book.price * line.quantity, 0);
  const loading = Boolean(ids) && data?.key !== ids && failedKey !== ids && !summary;
  const failed = failedKey === ids && !summary;

  const footer = cart.count > 0 && summary ? (
    <div className="grid gap-3">
      <dl className="grid gap-1.5 text-[0.9375rem]">
        <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd><Price amount={subtotal} /></dd></div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Envío</dt>
          <dd className="text-right text-text">{summary.shipping.mode === "flat" ? formatMXN(summary.shipping.price) : "Se calcula con tu código postal"}</dd>
        </div>
      </dl>
      <ButtonLink href="/carrito" onClick={closeDrawer} variant="accent" size="lg" full>Ir a pagar</ButtonLink>
      <Button variant="ghost" full onClick={closeDrawer}>Seguir explorando</Button>
      <p className="flex items-center justify-center gap-1.5 text-xs text-muted"><ShieldCheck size={14} aria-hidden="true" /> Pago seguro con Mercado Pago · Envíos a todo México</p>
    </div>
  ) : undefined;

  return (
    <Drawer open={drawerOpen} onClose={closeDrawer} title={cart.count ? `Tu carrito (${cart.count})` : "Tu carrito"} footer={footer}>
      {cart.count === 0 ? (
        <div className="grid justify-items-center gap-4 px-6 py-16 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-paper-2 text-ink"><ShoppingBag size={24} aria-hidden="true" /></span>
          <p className="font-serif text-2xl text-ink">Tu carrito está vacío</p>
          <p className="max-w-xs text-muted">Explora el catálogo por corriente teórica, tema clínico o etapa de la vida.</p>
          <ButtonLink href="/catalogo" onClick={closeDrawer} variant="primary">Explorar el catálogo</ButtonLink>
        </div>
      ) : failed ? (
        <div role="alert" className="grid justify-items-center gap-3 px-6 py-16 text-center">
          <p className="font-serif text-xl text-ink">No pudimos cargar tu carrito</p>
          <p className="text-muted">Revisa tu conexión. Tus libros siguen guardados en este dispositivo.</p>
          <Button variant="secondary" onClick={() => { setFailedKey(""); setAttempt((n) => n + 1); }}>Reintentar</Button>
        </div>
      ) : loading ? (
        <ul aria-busy="true" aria-label="Cargando carrito" className="grid gap-5 p-5">
          {cart.lines.map((line) => <li key={line.bookId} className="flex gap-4"><Skeleton className="h-24 w-16" /><div className="grid flex-1 content-start gap-2"><Skeleton className="h-4 w-4/5" /><Skeleton className="h-3 w-1/2" /><Skeleton className="mt-3 h-9 w-28" /></div></li>)}
        </ul>
      ) : (
        <>
          {summary && summary.shipping.mode === "flat" && (
            <p className="flex items-center gap-2 border-b border-line bg-paper-2/60 px-5 py-3 text-sm text-text"><Truck size={16} aria-hidden="true" className="shrink-0 text-ink" /> Envío a todo México por {formatMXN(summary.shipping.price)}.</p>
          )}
          <ul className="divide-y divide-line px-5">
            {lines.map(({ book, quantity }) => {
              const max = Math.min(10, book.stock);
              return (
                <li key={book.id} className="flex gap-4 py-5">
                  <Link href={`/libro/${book.slug}`} onClick={closeDrawer} className="w-16 shrink-0" tabIndex={-1} aria-hidden="true">
                    <BookCover title={book.title} src={book.coverImage} sizes="64px" />
                  </Link>
                  <div className="grid min-w-0 flex-1 content-start gap-1">
                    <Link href={`/libro/${book.slug}`} onClick={closeDrawer} className="font-medium leading-snug text-ink hover:underline">{book.title}</Link>
                    <p className="truncate text-sm text-muted">{book.author}</p>
                    <div className="mt-2 flex items-center justify-between gap-3">
                      <QuantityStepper title={book.title} quantity={quantity} max={max} onChange={(value) => cart.setQuantity(book.id, value)} />
                      <Price amount={book.price * quantity} className="text-[0.9375rem]" />
                    </div>
                    {book.stock === 0 && <p className="text-sm font-medium text-danger">Este libro se agotó. Quítalo para continuar.</p>}
                    {book.stock > 0 && quantity > book.stock && <p className="text-sm font-medium text-warning">Solo quedan {book.stock}.</p>}
                    <button type="button" onClick={() => cart.remove(book.id)} className="mt-1 inline-flex min-h-11 w-fit items-center gap-1.5 text-sm text-muted hover:text-danger">
                      <Trash2 size={15} aria-hidden="true" /> Quitar<span className="sr-only"> {book.title}</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Drawer>
  );
}

/** Selector de cantidad con botones de 44px y anuncio para lectores de pantalla. */
export function QuantityStepper({ title, quantity, max, onChange, min = 1 }: { title: string; quantity: number; max: number; onChange: (value: number) => void; min?: number }) {
  return (
    <div role="group" aria-label={`Cantidad de ${title}`} className="inline-flex items-center rounded-control border border-line-strong bg-surface">
      <button type="button" onClick={() => onChange(quantity - 1)} disabled={quantity <= min} aria-label="Quitar uno" className="grid size-11 place-items-center rounded-l-control text-ink hover:bg-paper-2 disabled:text-muted/50">
        <Minus size={16} aria-hidden="true" />
      </button>
      <output aria-live="polite" className="min-w-8 text-center font-semibold tabular-nums text-ink">{quantity}</output>
      <button type="button" onClick={() => onChange(quantity + 1)} disabled={quantity >= max} aria-label="Agregar uno" className="grid size-11 place-items-center rounded-r-control text-ink hover:bg-paper-2 disabled:text-muted/50">
        <Plus size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
