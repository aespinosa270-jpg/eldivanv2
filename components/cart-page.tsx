"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, BadgePercent, Minus, Plus, ShoppingBag, Trash2, Truck } from "lucide-react";
import type { Book } from "@/lib/types";
import { useCart } from "@/components/cart-provider";
import { cfdiUses, taxSystems } from "@/lib/fiscal";

const money = (n: number) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 2 }).format(n);
const STATES = ["Aguascalientes", "Baja California", "Baja California Sur", "Campeche", "Chiapas", "Chihuahua", "Ciudad de México", "Coahuila", "Colima", "Durango", "Estado de México", "Guanajuato", "Guerrero", "Hidalgo", "Jalisco", "Michoacán", "Morelos", "Nayarit", "Nuevo León", "Oaxaca", "Puebla", "Querétaro", "Quintana Roo", "San Luis Potosí", "Sinaloa", "Sonora", "Tabasco", "Tamaulipas", "Tlaxcala", "Veracruz", "Yucatán", "Zacatecas"];
type Rate = { quotationId: string; rateId: string; provider: string; service: string; price: number; days?: number };
const emptyAddress = { name: "", phone: "", street: "", neighborhood: "", city: "", state: "", postalCode: "", references: "" };
const emptyFiscal = { rfc: "", legalName: "", taxSystem: "", postalCode: "", cfdiUse: "G03" };

export default function CartPage({ books, customer }: { books: Book[]; customer: { name: string; email: string } | null }) {
  const cart = useCart();
  const router = useRouter();
  const [couponCode, setCouponCode] = useState("");
  const [coupon, setCoupon] = useState<{ code: string; percent: number } | null>(null);
  const [couponError, setCouponError] = useState("");
  const [address, setAddress] = useState(emptyAddress);
  const [rates, setRates] = useState<Rate[]>([]);
  const [rateId, setRateId] = useState("");
  const [quoting, setQuoting] = useState(false);
  const [wantsInvoice, setWantsInvoice] = useState(false);
  const [fiscal, setFiscal] = useState(emptyFiscal);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState<{ id: string; total: number } | null>(null);

  const lines = useMemo(() => cart.lines.flatMap((line) => { const book = books.find((item) => item.id === line.bookId); return book ? [{ ...line, book }] : []; }), [cart.lines, books]);
  const subtotal = lines.reduce((sum, line) => sum + line.book.price * line.quantity, 0);
  const discount = coupon ? Math.round(subtotal * coupon.percent) / 100 : 0;
  const rate = rates.find((item) => item.rateId === rateId);
  const total = subtotal - discount + (rate?.price ?? 0);
  const cartKey = lines.map((line) => `${line.bookId}:${line.quantity}`).join(",");

  useEffect(() => {
    if (!customer || !lines.length || complete) return;
    const timer = window.setTimeout(() => {
      void fetch("/api/account/cart-activity", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: lines.map(({ bookId, quantity }) => ({ bookId, quantity })) }) });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [customer, lines, complete]);

  // Any change to the destination or the cart invalidates the shipping quote.
  const [quotedFor, setQuotedFor] = useState("");
  const currentKey = `${address.postalCode}|${address.state}|${address.city}|${address.neighborhood}|${cartKey}`;
  const quoteIsStale = rates.length > 0 && quotedFor !== currentKey;

  if (complete) return <section className="cart-success"><span><ShoppingBag size={24}/></span><p className="admin-eyebrow">PEDIDO RECIBIDO</p><h1 className="editorial-serif">Gracias por tu compra</h1><p>Tu pedido <b>{complete.id}</b> quedó registrado por {money(complete.total)}. Te contactaremos para indicarte cómo completar el pago.</p><Link href="/cuenta" className="admin-primary">Consultar mi pedido</Link><Link href="/catalogo" className="cart-back-link">Seguir explorando</Link></section>;
  if (!lines.length) return <section className="cart-empty"><span><ShoppingBag size={25}/></span><h1 className="editorial-serif">Tu carrito está vacío</h1><p>Encuentra un libro para comenzar.</p><Link href="/catalogo" className="admin-primary">Explorar catálogo</Link></section>;

  const setField = (key: keyof typeof emptyAddress) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setAddress((current) => ({ ...current, [key]: key === "postalCode" ? event.target.value.replace(/\D/g, "").slice(0, 5) : event.target.value }));
  const setFiscalField = (key: keyof typeof emptyFiscal) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setFiscal((current) => ({ ...current, [key]: key === "rfc" ? event.target.value.toUpperCase().replace(/\s/g, "") : key === "postalCode" ? event.target.value.replace(/\D/g, "").slice(0, 5) : event.target.value }));

  async function applyCoupon() {
    setCouponError(""); setCoupon(null);
    const response = await fetch("/api/account/coupons", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: couponCode }) });
    const result = await response.json();
    if (!response.ok) { setCouponError(result.error || "No se pudo validar el cupón."); return; }
    setCoupon(result);
  }

  async function calculateShipping() {
    setError(""); setRates([]); setRateId("");
    if (!/^\d{5}$/.test(address.postalCode) || !address.state || !address.city.trim()) { setError("Escribe código postal, estado y ciudad para calcular el envío."); return; }
    setQuoting(true);
    const response = await fetch("/api/shipping/quote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ postalCode: address.postalCode, state: address.state, city: address.city, neighborhood: address.neighborhood, items: lines.map(({ quantity }) => ({ quantity })) }) });
    const result = await response.json().catch(() => ({})); setQuoting(false);
    if (!response.ok) { setError(result.error || "No se pudo calcular el envío."); return; }
    setRates(result.rates); setRateId(result.rates[0]?.rateId || ""); setQuotedFor(currentKey);
  }

  async function submitOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!customer) return;
    if (!rate || quoteIsStale) { setError("Calcula y elige el envío antes de continuar."); return; }
    setBusy(true); setError("");
    const response = await fetch("/api/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      shipTo: address, shipping: { quotationId: rate.quotationId, rateId: rate.rateId }, couponCode: coupon?.code,
      invoice: wantsInvoice, fiscal: wantsInvoice ? fiscal : undefined, items: lines.map(({ bookId, quantity }) => ({ bookId, quantity })),
    }) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) { setBusy(false); setError(result.error || "No se pudo confirmar el pedido."); return; }
    cart.clear();
    if (result.paymentUrl) { window.location.assign(result.paymentUrl); return; }
    if (result.paymentError) { router.push(`/pedido/${encodeURIComponent(result.order.id)}`); return; }
    setBusy(false); setComplete({ id: result.order.id, total: result.order.total });
  }

  return <><div className="cart-title"><div><p className="admin-eyebrow">EL DIVÁN · COMPRA</p><h1 className="editorial-serif">Tu carrito</h1></div><Link href="/catalogo" className="cart-back-link"><ArrowLeft size={14}/> Volver al catálogo</Link></div>
    <div className="cart-layout">
      <section className="cart-lines">{lines.map(({ book, quantity }) => <article className="cart-line" key={book.id}>
        <div className="cart-cover">{book.coverImage ? <img src={book.coverImage} alt={`Portada de ${book.title}`}/> : book.title}</div>
        <div className="cart-line-info"><b>{book.title}</b><small>{book.author} · {book.publisher}</small><span>{book.stock} disponibles</span>
          <div className="cart-quantity"><button onClick={() => cart.setQuantity(book.id, quantity - 1)} aria-label="Disminuir"><Minus size={13}/></button><b>{quantity}</b><button disabled={quantity >= 10 || quantity >= book.stock} onClick={() => cart.setQuantity(book.id, quantity + 1)} aria-label="Aumentar"><Plus size={13}/></button><button className="cart-remove" onClick={() => cart.remove(book.id)} aria-label="Quitar"><Trash2 size={14}/></button></div></div>
        <b className="cart-line-price">{money(book.price * quantity)}</b></article>)}</section>
      <aside className="cart-summary"><h2>Resumen</h2>
        <div className="cart-coupon"><label htmlFor="coupon">Cupón de lealtad</label><div><input id="coupon" value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} placeholder="DIVAN10-…"/><button type="button" onClick={applyCoupon} disabled={!customer || !couponCode}>Aplicar</button></div>{!customer && <small>Inicia sesión para usar un cupón personal.</small>}{couponError && <small className="cart-error">{couponError}</small>}{coupon && <small className="cart-coupon-ok"><BadgePercent size={13}/> Cupón aplicado: {coupon.percent}%</small>}</div>
        <div className="cart-totals"><p><span>Subtotal</span><b>{money(subtotal)}</b></p>{coupon && <p><span>Descuento</span><b>−{money(discount)}</b></p>}<p><span>Envío</span><b>{rate && !quoteIsStale ? money(rate.price) : "Por calcular"}</b></p><p className="cart-grand-total"><span>Total</span><b>{money(total)}</b></p></div>
        {customer ? <form className="cart-checkout" onSubmit={submitOrder}>
          <label>Cuenta<input readOnly value={`${customer.name} · ${customer.email}`}/></label>
          <p className="cart-form-title">Dirección de entrega</p>
          <label>Nombre de quien recibe<input value={address.name} onChange={setField("name")} placeholder={customer.name} maxLength={100}/></label>
          <label>Teléfono (10 dígitos)<input value={address.phone} onChange={setField("phone")} inputMode="tel" required maxLength={16} autoComplete="tel"/></label>
          <label>Calle y número<input value={address.street} onChange={setField("street")} required maxLength={150} autoComplete="address-line1"/></label>
          <div className="cart-grid"><label>Colonia<input value={address.neighborhood} onChange={setField("neighborhood")} required maxLength={100}/></label><label>C.P.<input value={address.postalCode} onChange={setField("postalCode")} required inputMode="numeric" pattern="\d{5}" autoComplete="postal-code"/></label></div>
          <div className="cart-grid"><label>Ciudad o municipio<input value={address.city} onChange={setField("city")} required maxLength={100}/></label><label>Estado<select value={address.state} onChange={setField("state")} required><option value="">Elige…</option>{STATES.map((state) => <option key={state}>{state}</option>)}</select></label></div>
          <label>Referencias (opcional)<input value={address.references} onChange={setField("references")} maxLength={200}/></label>
          <button type="button" className="cart-secondary" onClick={calculateShipping} disabled={quoting}><Truck size={14}/> {quoting ? "Calculando…" : "Calcular envío"}</button>
          {rates.length > 0 && <div className="cart-rates" role="radiogroup" aria-label="Opciones de envío">{rates.map((item) => <label key={item.rateId} className={item.rateId === rateId ? "cart-rate on" : "cart-rate"}><input type="radio" name="rate" checked={item.rateId === rateId} onChange={() => setRateId(item.rateId)}/><span><b>{item.provider}</b><small>{item.service}{item.days ? ` · ${item.days} día${item.days === 1 ? "" : "s"}` : ""}</small></span><b>{money(item.price)}</b></label>)}</div>}
          {quoteIsStale && <small className="cart-error">Cambiaste la dirección o el carrito: vuelve a calcular el envío.</small>}
          <label className="cart-check"><input type="checkbox" checked={wantsInvoice} onChange={(e) => setWantsInvoice(e.target.checked)}/> Necesito factura (CFDI)</label>
          {wantsInvoice && <div className="cart-invoice">
            <label>RFC<input value={fiscal.rfc} onChange={setFiscalField("rfc")} required maxLength={13} autoCapitalize="characters"/></label>
            <label>Nombre o razón social<input value={fiscal.legalName} onChange={setFiscalField("legalName")} required maxLength={254}/><small>Tal como aparece en tu constancia de situación fiscal, sin el régimen societario si no lo incluye.</small></label>
            <label>Régimen fiscal<select value={fiscal.taxSystem} onChange={setFiscalField("taxSystem")} required><option value="">Elige…</option>{Object.entries(taxSystems).map(([code, label]) => <option key={code} value={code}>{code} · {label}</option>)}</select></label>
            <div className="cart-grid"><label>C.P. fiscal<input value={fiscal.postalCode} onChange={setFiscalField("postalCode")} required inputMode="numeric" pattern="\d{5}"/></label><label>Uso del CFDI<select value={fiscal.cfdiUse} onChange={setFiscalField("cfdiUse")} required>{Object.entries(cfdiUses).map(([code, label]) => <option key={code} value={code}>{code} · {label}</option>)}</select></label></div>
          </div>}
          {error && <p className="cart-error" role="alert">{error}</p>}
          <button className="admin-primary" disabled={busy || quoting}>{busy ? "Creando pedido…" : "Confirmar y pagar"}</button>
          <small>Al confirmar, tus libros se reservan 24 horas mientras completas el pago.</small>
        </form> : <div className="cart-sign-in"><p>Inicia sesión o crea una cuenta para completar tu compra.</p><Link href="/cuenta" className="admin-primary">Ir a mi cuenta</Link></div>}
      </aside></div></>;
}
