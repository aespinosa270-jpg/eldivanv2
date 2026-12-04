"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, ExternalLink, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatMXN } from "@/lib/format";

/**
 * Cobro con el Payment Brick de Mercado Pago (tarjetas, cuenta de Mercado Pago, OXXO/PayCash y ventanilla)
 * más un botón propio para SPEI, que el Brick no ofrece en México. El Brick solo tokeniza la tarjeta en el
 * navegador; el cobro lo hace /api/account/orders/pay con el total guardado en el servidor.
 */
type Attempt = { kind: string; status: string; ticketUrl?: string; reference?: string; expiresAt?: string };
type Props = { orderId: string; amount: number; email: string; publicKey: string; preferenceId?: string; attempt?: Attempt };
type BrickController = { unmount: () => void };
type MercadoPagoCtor = new (key: string, options: { locale: string }) => { bricks: () => { create: (kind: string, container: string, settings: unknown) => Promise<BrickController> } };
declare global { interface Window { MercadoPago?: MercadoPagoCtor } }

const SDK = "https://sdk.mercadopago.com/js/v2";
function loadSdk(): Promise<void> {
  if (window.MercadoPago) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SDK}"]`);
    const script = existing || Object.assign(document.createElement("script"), { src: SDK, async: true });
    script.addEventListener("load", () => resolve(), { once: true });
    script.addEventListener("error", () => reject(new Error("sdk")), { once: true });
    if (!existing) document.head.appendChild(script);
  });
}
const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
const until = (iso?: string) => iso ? new Intl.DateTimeFormat("es-MX", { dateStyle: "long", timeStyle: "short", timeZone: "America/Mexico_City" }).format(new Date(iso)) : "";

async function pay(orderId: string, kind: string, formData: unknown) {
  const response = await fetch("/api/account/orders/pay", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId, kind, formData, attemptKey: newKey() }) });
  const result = await response.json().catch(() => ({}));
  return { ok: response.ok, ...result } as { ok: boolean; status?: "paid" | "pending" | "rejected"; error?: string; ticketUrl?: string; reference?: string; expiresAt?: string };
}

export default function PaymentPanel({ orderId, amount, email, publicKey, preferenceId, attempt: initialAttempt }: Props) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState<Attempt | undefined>(initialAttempt?.status === "action_required" ? initialAttempt : undefined);
  const controller = useRef<BrickController | null>(null);

  useEffect(() => {
    if (attempt) return;
    let cancelled = false;
    loadSdk().then(async () => {
      if (cancelled || !window.MercadoPago) return;
      const mp = new window.MercadoPago(publicKey, { locale: "es-MX" });
      controller.current = await mp.bricks().create("payment", "pago-mercadopago", {
        initialization: { amount, payer: { email }, ...(preferenceId ? { preferenceId } : {}) },
        customization: {
          paymentMethods: { creditCard: "all", debitCard: "all", prepaidCard: "all", ticket: "all", atm: "all", ...(preferenceId ? { mercadoPago: "all" } : {}) },
          visual: { style: { theme: "default", customVariables: { baseColor: "#1d2d4c" } } },
        },
        callbacks: {
          onReady: () => { if (!cancelled) setReady(true); },
          onError: (brickError: unknown) => { console.error("[pago] brick", brickError); },
          // Se resuelve solo si el cobro terminó (aprobado o con ficha); se rechaza para que el Brick permita reintentar.
          onSubmit: async ({ selectedPaymentMethod, formData }: { selectedPaymentMethod: string; formData: unknown }) => {
            setError("");
            const result = await pay(orderId, selectedPaymentMethod, formData).catch(() => ({ ok: false, error: "Sin conexión. Revisa tu internet; no se hizo ningún cargo." } as Awaited<ReturnType<typeof pay>>));
            if (result.status === "paid") { router.refresh(); return; }
            if (result.status === "pending") { setAttempt({ kind: selectedPaymentMethod, status: "action_required", ticketUrl: result.ticketUrl, reference: result.reference, expiresAt: result.expiresAt }); router.refresh(); return; }
            setError(result.error || "No pudimos procesar el pago.");
            throw new Error(result.error || "rechazado");
          },
        },
      });
    }).catch(() => { if (!cancelled) setError("No se pudo cargar el formulario de pago de Mercado Pago. Revisa tu conexión o desactiva bloqueadores de anuncios y recarga la página."); });
    return () => { cancelled = true; controller.current?.unmount(); controller.current = null; };
  }, [attempt, amount, email, orderId, preferenceId, publicKey, router]);

  async function payWithSpei() {
    setBusy(true); setError("");
    try {
      const result = await pay(orderId, "bank_transfer", {});
      if (result.status === "pending") { setAttempt({ kind: "bank_transfer", status: "action_required", ticketUrl: result.ticketUrl, reference: result.reference, expiresAt: result.expiresAt }); router.refresh(); }
      else setError(result.error || "No pudimos generar la CLABE. Intenta de nuevo.");
    } catch { setError("Sin conexión. Revisa tu internet e inténtalo de nuevo."); }
    finally { setBusy(false); }
  }

  if (attempt) {
    const spei = attempt.kind === "bank_transfer";
    return (
      <section aria-labelledby="pago-pendiente" className="rounded-card border border-line bg-surface p-5">
        <h2 id="pago-pendiente" className="font-sans text-base font-semibold tracking-normal">{spei ? "Transfiere por SPEI para completar tu compra" : "Paga tu ficha para completar tu compra"}</h2>
        <p className="mt-2 text-sm text-text">Total: <b>{formatMXN(amount)}</b>{attempt.expiresAt ? <> · vence el <b>{until(attempt.expiresAt)}</b></> : null}. Te avisaremos por correo en cuanto se acredite; tus libros siguen apartados hasta entonces.</p>
        {attempt.reference && <p className="mt-3 text-sm">{spei ? "CLABE / referencia" : "Referencia"}: <b className="font-mono text-base tracking-wide">{attempt.reference}</b></p>}
        <div className="mt-4 flex flex-wrap gap-3">
          {attempt.ticketUrl && <a href={attempt.ticketUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-control bg-ink px-4 text-sm font-semibold text-on-ink">{spei ? "Ver instrucciones de transferencia" : "Ver e imprimir mi ficha"} <ExternalLink size={15} aria-hidden="true" /><span className="sr-only"> (se abre en otra pestaña)</span></a>}
          <Button variant="secondary" onClick={() => setAttempt(undefined)}>Pagar con otro medio</Button>
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="pagar" className="grid gap-4">
      <h2 id="pagar" className="font-sans text-base font-semibold tracking-normal">Paga {formatMXN(amount)} con Mercado Pago</h2>
      {!ready && !error && <p className="flex items-center gap-2 text-sm text-muted"><Loader2 size={16} className="animate-spin" aria-hidden="true" /> Cargando el formulario de pago seguro…</p>}
      <div id="pago-mercadopago" />
      <div className="rounded-card border border-line bg-surface p-4">
        <p className="flex items-center gap-2 text-sm font-semibold text-ink"><Building2 size={16} aria-hidden="true" /> Transferencia SPEI</p>
        <p className="mt-1 text-sm text-muted">Te damos una CLABE para transferir desde tu banca en línea. Se acredita en minutos.</p>
        <Button className="mt-3" variant="secondary" onClick={payWithSpei} disabled={busy}>{busy ? "Generando CLABE…" : "Pagar con transferencia SPEI"}</Button>
      </div>
      {error && <p role="alert" className="rounded-control bg-danger-soft p-3 text-sm font-medium text-danger">{error}</p>}
    </section>
  );
}
