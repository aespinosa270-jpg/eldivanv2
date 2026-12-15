"use client";

import { ON_DEMAND_DELIVERY_TEXT } from "@/config/site";
import FreeShippingProgress from "@/components/free-shipping-progress";
import { freeShippingStatus, type FreeShippingRule } from "@/lib/free-shipping";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AlertCircle, BadgePercent, Check, Lock, ShoppingBag, Trash2, Truck } from "lucide-react";
import BookCover from "@/components/book-cover";
import TrustStrip from "@/components/trust-strip";
import { useCart } from "@/components/cart-provider";
import { Button, ButtonLink } from "@/components/ui/button";
import { Checkbox, Input, Select, controlClass } from "@/components/ui/field";
import { Price } from "@/components/ui/price";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { StockBadge } from "@/components/ui/stock-badge";
import { cn } from "@/lib/cn";
import { hasErrors, validateAddress, validateFiscalFields, type AddressFields, type FieldErrors, type FiscalFields } from "@/lib/checkout-validation";
import { cfdiUses, taxSystems } from "@/lib/fiscal";
import { formatMXN, canOrder, maxOrderable } from "@/lib/format";
import type { Book } from "@/lib/types";

const STATES = ["Aguascalientes", "Baja California", "Baja California Sur", "Campeche", "Chiapas", "Chihuahua", "Ciudad de México", "Coahuila", "Colima", "Durango", "Estado de México", "Guanajuato", "Guerrero", "Hidalgo", "Jalisco", "Michoacán", "Morelos", "Nayarit", "Nuevo León", "Oaxaca", "Puebla", "Querétaro", "Quintana Roo", "San Luis Potosí", "Sinaloa", "Sonora", "Tabasco", "Tamaulipas", "Tlaxcala", "Veracruz", "Yucatán", "Zacatecas"];
type Rate = { quotationId: string; rateId: string; provider: string; service: string; price: number; days?: number };
type Step = "address" | "shipping" | "invoice" | "review";
const STEP_ORDER: Step[] = ["address", "shipping", "invoice", "review"];
const emptyAddress: AddressFields = { name: "", phone: "", street: "", neighborhood: "", city: "", state: "", postalCode: "", references: "" };
const emptyFiscal: FiscalFields = { rfc: "", legalName: "", taxSystem: "", postalCode: "", cfdiUse: "G03" };

/**
 * Carrito y checkout por pasos: dirección → envío → factura (opcional) → pago.
 * Las llamadas a la API (cotización, cupón, actividad del carrito y checkout) son las mismas de antes.
 */
export default function CartPage({ books, customer, onlinePayment, freeShipping }: { books: Book[]; customer: { name: string; email: string } | null; onlinePayment: boolean; freeShipping?: FreeShippingRule }) {
  const cart = useCart();
  const router = useRouter();
  const [couponCode, setCouponCode] = useState("");
  const [coupon, setCoupon] = useState<{ code: string; percent: number } | null>(null);
  const [couponError, setCouponError] = useState("");
  const [address, setAddress] = useState(emptyAddress);
  const [addressErrors, setAddressErrors] = useState<FieldErrors<AddressFields>>({});
  const [rates, setRates] = useState<Rate[]>([]);
  const [rateId, setRateId] = useState("");
  const [quoting, setQuoting] = useState(false);
  const [quoteFallback, setQuoteFallback] = useState(false);
  const [wantsInvoice, setWantsInvoice] = useState(false);
  const [fiscal, setFiscal] = useState(emptyFiscal);
  const [fiscalErrors, setFiscalErrors] = useState<FieldErrors<FiscalFields>>({});
  const [stepError, setStepError] = useState<{ step: Step; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState<{ id: string; total: number } | null>(null);
  const [step, setStep] = useState<Step>("address");
  const [reached, setReached] = useState(0);
  const headings = useRef<Partial<Record<Step, HTMLHeadingElement | null>>>({});

  const lines = useMemo(() => cart.lines.flatMap((line) => { const book = books.find((item) => item.id === line.bookId); return book ? [{ ...line, book }] : []; }), [cart.lines, books]);
  const subtotal = lines.reduce((sum, line) => sum + line.book.price * line.quantity, 0);
  const discount = coupon ? Math.round(subtotal * coupon.percent) / 100 : 0;
  const rate = rates.find((item) => item.rateId === rateId);
  const cartKey = lines.map((line) => `${line.bookId}:${line.quantity}`).join(",");
  const unavailable = lines.filter(({ book, quantity }) => !canOrder(book) || (!book.onDemand && quantity > book.stock));

  useEffect(() => {
    if (!customer || !lines.length || complete) return;
    const timer = window.setTimeout(() => {
      void fetch("/api/account/cart-activity", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: lines.map(({ bookId, quantity }) => ({ bookId, quantity })) }) }).catch(() => undefined);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [customer, lines, complete]);

  // Cualquier cambio en el destino o el carrito invalida la cotización de envío.
  const [quotedFor, setQuotedFor] = useState("");
  const currentKey = `${address.postalCode}|${address.state}|${address.city}|${address.neighborhood}|${cartKey}`;
  const quoteIsStale = rates.length > 0 && quotedFor !== currentKey;
  const shippingKnown = Boolean(rate) && !quoteIsStale;
  // Misma regla que aplica el servidor: envío gratis sobre el monto de libros ya con descuento.
  const freeShip = freeShippingStatus(freeShipping, subtotal - discount).applies;
  const shippingPrice = (price: number) => (freeShip ? 0 : price);
  const total = subtotal - discount + (shippingKnown && rate ? shippingPrice(rate.price) : 0);

  function goTo(next: Step) {
    setStep(next);
    setStepError(null);
    setReached((current) => Math.max(current, STEP_ORDER.indexOf(next)));
    window.setTimeout(() => headings.current[next]?.focus(), 0);
  }

  if (complete) return (
    <section className="mx-auto grid max-w-xl justify-items-center gap-4 py-10 text-center">
      <span className="grid size-14 place-items-center rounded-full bg-success-soft text-success"><Check size={26} aria-hidden="true" /></span>
      <p className="eyebrow">Pedido registrado</p>
      <h1 className="text-title">Gracias por tu compra</h1>
      <p className="text-lg text-text">Tu pedido <b>{complete.id}</b> por <b>{formatMXN(complete.total)}</b> quedó registrado. Apartamos tus libros 24 horas y te escribiremos para indicarte cómo completar el pago.</p>
      <div className="flex flex-wrap justify-center gap-3"><ButtonLink href={`/pedido/${encodeURIComponent(complete.id)}`}>Ver mi pedido</ButtonLink><ButtonLink href="/catalogo" variant="secondary">Seguir explorando</ButtonLink></div>
    </section>
  );

  if (!lines.length) return (
    <section className="mx-auto grid max-w-xl justify-items-center gap-4 py-12 text-center">
      <span className="grid size-14 place-items-center rounded-full bg-paper-2 text-ink"><ShoppingBag size={24} aria-hidden="true" /></span>
      <h1 className="text-title">Tu carrito está vacío</h1>
      <p className="max-w-md text-lg text-muted">Cuando agregues un libro aparecerá aquí. Tu carrito se guarda en este dispositivo.</p>
      <ButtonLink href="/catalogo" size="lg">Explorar el catálogo</ButtonLink>
    </section>
  );

  const setField = (key: keyof AddressFields) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const value = key === "postalCode" ? event.target.value.replace(/\D/g, "").slice(0, 5) : event.target.value;
    setAddress((current) => ({ ...current, [key]: value }));
    if (addressErrors[key]) setAddressErrors((current) => ({ ...current, [key]: undefined }));
  };
  const setFiscalField = (key: keyof FiscalFields) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const value = key === "rfc" ? event.target.value.toUpperCase().replace(/\s/g, "") : key === "postalCode" ? event.target.value.replace(/\D/g, "").slice(0, 5) : event.target.value;
    setFiscal((current) => ({ ...current, [key]: value }));
    if (fiscalErrors[key]) setFiscalErrors((current) => ({ ...current, [key]: undefined }));
  };

  async function applyCoupon() {
    setCouponError(""); setCoupon(null);
    try {
      const response = await fetch("/api/account/coupons", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: couponCode }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) { setCouponError(result.error || "No se pudo validar el cupón."); return; }
      setCoupon(result);
    } catch { setCouponError("Sin conexión. Inténtalo de nuevo."); }
  }

  async function continueToShipping(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors = validateAddress(address, customer?.name ?? "");
    setAddressErrors(errors);
    if (hasErrors(errors)) { document.getElementById(`dir-${Object.keys(errors)[0]}`)?.focus(); return; }
    if (rates.length && !quoteIsStale) { goTo("shipping"); return; }
    setStepError(null); setRates([]); setRateId(""); setQuoting(true);
    try {
      const response = await fetch("/api/shipping/quote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ postalCode: address.postalCode, state: address.state, city: address.city, neighborhood: address.neighborhood, items: lines.map(({ bookId, quantity }) => ({ bookId, quantity })) }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) { setStepError({ step: "address", message: result.error || "No se pudo calcular el envío. Revisa el código postal e inténtalo de nuevo." }); return; }
      setRates(result.rates); setRateId(result.rates[0]?.rateId || ""); setQuotedFor(currentKey); setQuoteFallback(Boolean(result.fallback));
      goTo("shipping");
    } catch {
      setStepError({ step: "address", message: "Sin conexión: no pudimos calcular el envío. Revisa tu internet e inténtalo de nuevo." });
    } finally { setQuoting(false); }
  }

  function continueToPayment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (wantsInvoice) {
      const errors = validateFiscalFields(fiscal);
      setFiscalErrors(errors);
      if (hasErrors(errors)) { document.getElementById(`fis-${Object.keys(errors)[0]}`)?.focus(); return; }
    }
    goTo("review");
  }

  async function submitOrder() {
    if (!customer) return;
    if (unavailable.length) { setStepError({ step: "review", message: "Algunos libros de tu carrito ya no tienen existencias suficientes. Ajusta las cantidades para continuar." }); return; }
    if (!rate || quoteIsStale) { goTo("address"); setStepError({ step: "address", message: "Tu dirección o tu carrito cambiaron: vuelve a calcular el envío." }); return; }
    setBusy(true); setStepError(null);
    try {
      const response = await fetch("/api/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        shipTo: address, shipping: { quotationId: rate.quotationId, rateId: rate.rateId }, couponCode: coupon?.code,
        invoice: wantsInvoice, fiscal: wantsInvoice ? fiscal : undefined, items: lines.map(({ bookId, quantity }) => ({ bookId, quantity })),
      }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) { setBusy(false); setStepError({ step: "review", message: result.error || "No se pudo confirmar el pedido." }); return; }
      cart.clear();
      if (result.payAt) { router.push(result.payAt); return; }
      setBusy(false); setComplete({ id: result.order.id, total: result.order.total });
    } catch {
      setBusy(false);
      setStepError({ step: "review", message: "Sin conexión: no pudimos confirmar tu pedido. Revisa tu internet e inténtalo de nuevo; no se hizo ningún cargo." });
    }
  }

  const stepState = (name: Step) => step === name ? "active" : STEP_ORDER.indexOf(name) <= reached ? "done" : "pending";
  const errorFor = (name: Step) => stepError?.step === name ? <p role="alert" className="flex items-start gap-2 rounded-control bg-danger-soft p-3 text-sm font-medium text-danger"><AlertCircle size={18} aria-hidden="true" className="shrink-0" />{stepError.message}</p> : null;

  return (
    <div className="pb-24 lg:pb-0">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Compra</p>
          <h1 className="mt-1 text-title">Tu carrito</h1>
        </div>
        <Link href="/catalogo" className="inline-flex min-h-11 items-center text-[0.9375rem] font-semibold text-accent hover:underline">Seguir explorando</Link>
      </div>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] items-start gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          <section aria-labelledby="paso-libros" className="rounded-card border border-line bg-surface">
            <h2 id="paso-libros" className="border-b border-line px-5 py-4 font-sans text-base font-semibold tracking-normal">Tus libros <span className="font-normal text-muted">({cart.count})</span></h2>
            <ul className="divide-y divide-line">
              {lines.map(({ book, quantity }) => (
                <li key={book.id} className="flex gap-4 p-5">
                  <Link href={`/libro/${book.slug}`} className="w-16 shrink-0 sm:w-20" tabIndex={-1} aria-hidden="true"><BookCover title={book.title} src={book.coverImage} sizes="80px" /></Link>
                  <div className="grid min-w-0 flex-1 content-start gap-1">
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                      <Link href={`/libro/${book.slug}`} className="font-medium text-ink hover:underline">{book.title}</Link>
                      <Price amount={book.price * quantity} />
                    </div>
                    <p className="text-sm text-muted">{book.author} · {formatMXN(book.price)} c/u</p>
                    <StockBadge stock={book.stock} onDemand={book.onDemand} className="mt-1" />
                    {book.onDemand && ON_DEMAND_DELIVERY_TEXT && <p className="text-sm text-muted">{ON_DEMAND_DELIVERY_TEXT}</p>}
                    {!book.onDemand && book.stock > 0 && quantity > book.stock && <p className="text-sm font-medium text-warning">Solo quedan {book.stock}. Ajusta la cantidad.</p>}
                    {!canOrder(book) && <p className="text-sm font-medium text-danger">Se agotó. Quítalo para poder pagar.</p>}
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <QuantityStepper title={book.title} quantity={quantity} max={Math.max(1, maxOrderable(book))} onChange={(value) => cart.setQuantity(book.id, value)} />
                      <button type="button" onClick={() => cart.remove(book.id)} className="inline-flex min-h-11 items-center gap-1.5 px-1 text-sm text-muted hover:text-danger"><Trash2 size={16} aria-hidden="true" /> Quitar<span className="sr-only"> {book.title}</span></button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {!customer ? (
            <section aria-labelledby="paso-cuenta" className="rounded-card border border-line bg-surface p-5 sm:p-6">
              <h2 id="paso-cuenta" className="text-heading">Inicia sesión para pagar</h2>
              <p className="mt-2 max-w-prose text-text">Necesitas una cuenta para que podamos enviarte la confirmación, la guía de rastreo y tu factura. Tu carrito se queda guardado en este dispositivo.</p>
              <div className="mt-4 flex flex-wrap gap-3"><ButtonLink href="/cuenta">Iniciar sesión</ButtonLink><ButtonLink href="/cuenta?registro=1" variant="secondary">Crear una cuenta</ButtonLink></div>
            </section>
          ) : (
            <>
              <StepCard number={1} title="Contacto" state="done" summary={<>{customer.name} · {customer.email}</>} />

              <StepCard number={2} title="Dirección de entrega" state={stepState("address")} headingRef={(el) => { headings.current.address = el; }} onEdit={() => goTo("address")}
                summary={<>{address.street}, {address.neighborhood}, {address.city}, {address.state}, C.P. {address.postalCode}</>}>
                <form noValidate onSubmit={continueToShipping} className="grid gap-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input id="dir-name" label="Nombre de quien recibe" value={address.name} onChange={setField("name")} placeholder={customer.name} maxLength={100} autoComplete="name" error={addressErrors.name} hint="Si lo dejas vacío usamos el de tu cuenta." />
                    <Input id="dir-phone" label="Teléfono" value={address.phone} onChange={setField("phone")} type="tel" inputMode="tel" maxLength={16} autoComplete="tel" error={addressErrors.phone} hint="10 dígitos, para la paquetería." />
                  </div>
                  <Input id="dir-street" label="Calle y número" value={address.street} onChange={setField("street")} maxLength={150} autoComplete="address-line1" error={addressErrors.street} />
                  <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
                    <Input id="dir-neighborhood" label="Colonia" value={address.neighborhood} onChange={setField("neighborhood")} maxLength={100} autoComplete="address-level3" error={addressErrors.neighborhood} />
                    <Input id="dir-postalCode" label="Código postal" value={address.postalCode} onChange={setField("postalCode")} inputMode="numeric" autoComplete="postal-code" error={addressErrors.postalCode} />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input id="dir-city" label="Ciudad o municipio" value={address.city} onChange={setField("city")} maxLength={100} autoComplete="address-level2" error={addressErrors.city} />
                    <Select id="dir-state" label="Estado" value={address.state} onChange={setField("state")} autoComplete="address-level1" error={addressErrors.state}>
                      <option value="">Elige un estado</option>
                      {STATES.map((state) => <option key={state}>{state}</option>)}
                    </Select>
                  </div>
                  <Input id="dir-references" label="Referencias" optional value={address.references} onChange={setField("references")} maxLength={200} hint="Entre qué calles, color de fachada, horario para recibir." />
                  {errorFor("address")}
                  <Button type="submit" size="lg" disabled={quoting} className="justify-self-start"><Truck size={18} aria-hidden="true" /> {quoting ? "Calculando envío…" : "Continuar al envío"}</Button>
                </form>
              </StepCard>

              <StepCard number={3} title="Envío" state={stepState("shipping")} headingRef={(el) => { headings.current.shipping = el; }} onEdit={() => goTo("shipping")}
                summary={rate ? <>{rate.provider} · {rate.service}{rate.days ? ` · ${rate.days} día${rate.days === 1 ? "" : "s"} hábiles aprox.` : ""} · {freeShip ? "Gratis" : formatMXN(rate.price)}</> : null}>
                <form noValidate onSubmit={(event) => { event.preventDefault(); if (!rate) { setStepError({ step: "shipping", message: "Elige una opción de envío." }); return; } goTo("invoice"); }} className="grid gap-4">
                  {quoteIsStale && <p role="alert" className="text-sm font-medium text-warning">Cambiaste la dirección o el carrito. <button type="button" className="underline" onClick={() => goTo("address")}>Vuelve a calcular el envío</button>.</p>}
                  {quoteFallback && <p className="text-sm text-muted">No pudimos consultar las paqueterías en este momento, así que aplicamos nuestra tarifa estándar.</p>}
                  <fieldset className="grid gap-2">
                    <legend className="sr-only">Opciones de envío</legend>
                    {rates.map((item) => (
                      <label key={item.rateId} className={cn("flex min-h-14 cursor-pointer items-center gap-3 rounded-control border p-3 transition-colors", item.rateId === rateId ? "border-ink bg-paper" : "border-line-strong/60 hover:border-ink")}>
                        <input type="radio" name="rate" className="size-5 accent-ink" checked={item.rateId === rateId} onChange={() => setRateId(item.rateId)} />
                        <span className="grid flex-1 gap-0.5"><span className="font-medium text-ink">{item.provider}</span><span className="text-sm text-muted">{item.service}{item.days ? ` · llega en ${item.days} día${item.days === 1 ? "" : "s"} hábiles aprox.` : ""}</span></span>
                        <span className="font-semibold tabular-nums text-ink">{freeShip ? <><s className="mr-1.5 font-normal text-muted">{formatMXN(item.price)}</s>Gratis</> : formatMXN(item.price)}</span>
                      </label>
                    ))}
                  </fieldset>
                  <p className="text-sm text-muted">Te enviaremos la guía de rastreo cuando despachemos tu pedido.</p>
                  {errorFor("shipping")}
                  <Button type="submit" size="lg" className="justify-self-start" disabled={quoteIsStale}>Continuar</Button>
                </form>
              </StepCard>

              <StepCard number={4} title="Factura" optional state={stepState("invoice")} headingRef={(el) => { headings.current.invoice = el; }} onEdit={() => goTo("invoice")}
                summary={wantsInvoice ? <>Factura a {fiscal.legalName.toUpperCase()} · RFC {fiscal.rfc}</> : "Sin factura"}>
                <form noValidate onSubmit={continueToPayment} className="grid gap-4">
                  <Checkbox label="Necesito factura (CFDI 4.0)" checked={wantsInvoice} onChange={(event) => setWantsInvoice(event.target.checked)} />
                  {wantsInvoice && (
                    <div className="grid gap-4 border-l-2 border-line pl-4">
                      <p className="text-sm text-muted">Captura los datos tal como aparecen en tu constancia de situación fiscal. Emitimos la factura cuando se confirma el pago.</p>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Input id="fis-rfc" label="RFC" value={fiscal.rfc} onChange={setFiscalField("rfc")} maxLength={13} autoCapitalize="characters" error={fiscalErrors.rfc} />
                        <Input id="fis-postalCode" label="Código postal fiscal" value={fiscal.postalCode} onChange={setFiscalField("postalCode")} inputMode="numeric" error={fiscalErrors.postalCode} />
                      </div>
                      <Input id="fis-legalName" label="Nombre o razón social" value={fiscal.legalName} onChange={setFiscalField("legalName")} maxLength={254} error={fiscalErrors.legalName} hint="Sin el régimen societario (S.A. de C.V.) si tu constancia no lo incluye." />
                      <Select id="fis-taxSystem" label="Régimen fiscal" value={fiscal.taxSystem} onChange={setFiscalField("taxSystem")} error={fiscalErrors.taxSystem}>
                        <option value="">Elige tu régimen</option>
                        {Object.entries(taxSystems).map(([code, label]) => <option key={code} value={code}>{code} · {label}</option>)}
                      </Select>
                      <Select id="fis-cfdiUse" label="Uso del CFDI" value={fiscal.cfdiUse} onChange={setFiscalField("cfdiUse")} error={fiscalErrors.cfdiUse}>
                        {Object.entries(cfdiUses).map(([code, label]) => <option key={code} value={code}>{code} · {label}</option>)}
                      </Select>
                    </div>
                  )}
                  <Button type="submit" size="lg" className="justify-self-start">Continuar al pago</Button>
                </form>
              </StepCard>

              <StepCard number={5} title="Pago" state={stepState("review")} headingRef={(el) => { headings.current.review = el; }}>
                <div className="grid gap-4">
                  <div className="grid gap-2 rounded-control bg-paper p-4 text-[0.9375rem] text-text">
                    {onlinePayment ? (
                      <>
                        <p className="flex items-start gap-2"><Lock size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" /><span>Al confirmar te llevaremos a <b>Mercado Pago</b> para pagar con tarjeta u otro medio. Nunca vemos los datos de tu tarjeta.</span></p>
                        <p>Apartamos tus libros <b>24 horas</b>. Cuando Mercado Pago confirme el pago te avisaremos por correo y prepararemos tu envío. Si no terminas el pago, puedes retomarlo desde tu cuenta.</p>
                      </>
                    ) : (
                      <p>Registraremos tu pedido con pago pendiente y apartaremos tus libros <b>24 horas</b>. Te escribiremos para indicarte cómo completar el pago.</p>
                    )}
                  </div>
                  {errorFor("review")}
                  <Button variant="accent" size="lg" full onClick={submitOrder} disabled={busy || quoting || unavailable.length > 0}>
                    {busy ? (onlinePayment ? "Abriendo Mercado Pago…" : "Registrando pedido…") : `${onlinePayment ? "Confirmar y pagar" : "Confirmar pedido"} · ${formatMXN(total)}`}
                  </Button>
                  <p className="text-center text-sm text-muted">Al confirmar aceptas los <Link href="/terminos-y-condiciones" className="underline">términos y condiciones</Link>.</p>
                </div>
              </StepCard>
            </>
          )}
        </div>

        <aside aria-labelledby="resumen" className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:sticky lg:top-32">
          <div className="rounded-card border border-line bg-surface p-5">
            <h2 id="resumen" className="mb-4 font-sans text-base font-semibold tracking-normal">Resumen del pedido</h2>
            <ul className="grid gap-3">
              {lines.map(({ book, quantity }) => (
                <li key={book.id} className="flex items-center gap-3 text-sm">
                  <span className="w-10 shrink-0"><BookCover title={book.title} src={book.coverImage} sizes="40px" framed={false} /></span>
                  <span className="grid min-w-0 flex-1"><span className="line-clamp-2 text-text">{book.title}</span><span className="text-muted">Cantidad: {quantity}</span>{book.onDemand && <span className="text-muted">Bajo pedido{ON_DEMAND_DELIVERY_TEXT ? ` · ${ON_DEMAND_DELIVERY_TEXT}` : ""}</span>}</span>
                  <span className="tabular-nums text-text">{formatMXN(book.price * quantity)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-5 border-t border-line pt-4">
              <label htmlFor="coupon" className="text-sm font-medium text-text">Cupón</label>
              <div className="mt-1.5 flex gap-2">
                <input id="coupon" value={couponCode} onChange={(event) => setCouponCode(event.target.value.toUpperCase())} placeholder="DIVAN10-…" disabled={!customer} aria-describedby="coupon-help" className={cn(controlClass, "min-w-0 flex-1")} />
                <Button variant="secondary" onClick={applyCoupon} disabled={!customer || !couponCode}>Aplicar</Button>
              </div>
              <p id="coupon-help" aria-live="polite" className="mt-1.5 text-sm">
                {couponError ? <span className="font-medium text-danger">{couponError}</span>
                  : coupon ? <span className="inline-flex items-center gap-1 font-medium text-success"><BadgePercent size={15} aria-hidden="true" /> Cupón aplicado: {coupon.percent}% de descuento</span>
                  : !customer ? <span className="text-muted">Inicia sesión para usar un cupón.</span> : null}
              </p>
            </div>
            <dl className="mt-4 grid gap-2 border-t border-line pt-4 text-[0.9375rem]">
              <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="tabular-nums">{formatMXN(subtotal)}</dd></div>
              {coupon && <div className="flex justify-between text-success"><dt>Descuento</dt><dd className="tabular-nums">−{formatMXN(discount)}</dd></div>}
              <div className="flex justify-between gap-4"><dt className="text-muted">Envío</dt><dd className="text-right tabular-nums">{shippingKnown && rate ? (freeShip ? "Gratis" : formatMXN(rate.price)) : freeShip ? "Gratis" : "Se calcula con tu dirección"}</dd></div>
              <div className="pt-2"><FreeShippingProgress rule={freeShipping} amount={subtotal - discount} /></div>
              <div className="mt-2 flex items-baseline justify-between border-t border-line pt-3"><dt className="font-semibold text-ink">Total</dt><dd><Price amount={total} className="text-2xl" /></dd></div>
            </dl>
          </div>
          <div className="rounded-card border border-line p-5"><TrustStrip compact /></div>
        </aside>
      </div>

      <div data-bottom-bar className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgb(29_45_76/0.08)] backdrop-blur lg:hidden">
        <a href="#resumen" className="mx-auto flex max-w-xl items-center justify-between gap-4">
          <span className="text-sm text-muted">Total{!shippingKnown && " sin envío"}<span className="block text-xs underline">Ver resumen</span></span>
          <Price amount={total} className="text-xl" />
        </a>
      </div>
    </div>
  );
}

function StepCard({ number, title, state, summary, onEdit, optional, headingRef, children }: { number: number; title: string; state: "active" | "done" | "pending"; summary?: ReactNode; onEdit?: () => void; optional?: boolean; headingRef?: (el: HTMLHeadingElement | null) => void; children?: ReactNode }) {
  const id = `paso-${number}`;
  return (
    <section aria-labelledby={id} className={cn("rounded-card border bg-surface", state === "active" ? "border-ink/40 shadow-card" : "border-line")}>
      <div className="flex items-center gap-3 px-5 py-4">
        <span aria-hidden="true" className={cn("grid size-7 shrink-0 place-items-center rounded-full text-sm font-semibold", state === "done" ? "bg-success text-white" : state === "active" ? "bg-ink text-on-ink" : "bg-paper-2 text-muted")}>
          {state === "done" ? <Check size={15} /> : number}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={id} ref={headingRef} tabIndex={-1} className={cn("font-sans text-base font-semibold tracking-normal outline-none", state === "pending" && "text-muted")}>
            <span className="sr-only">Paso {number}: </span>{title}{optional && <span className="font-normal text-muted"> (opcional)</span>}
            <span className="sr-only">{state === "done" ? ", completado" : state === "active" ? ", actual" : ", pendiente"}</span>
          </h2>
          {state === "done" && summary && <p className="mt-0.5 truncate text-sm text-muted">{summary}</p>}
        </div>
        {state === "done" && onEdit && <Button variant="ghost" onClick={onEdit} className="px-3">Editar<span className="sr-only"> {title}</span></Button>}
      </div>
      {state === "active" && children && <div className="border-t border-line px-5 pb-5 pt-4">{children}</div>}
    </section>
  );
}
