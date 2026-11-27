"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

/** "Pagar ahora" button for an order that still waits for payment. */
export function PayOrderButton({ orderId, label = "Pagar ahora" }: { orderId: string; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function pay() {
    setBusy(true); setError("");
    const response = await fetch("/api/account/orders/pay", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId }) });
    const result = await response.json().catch(() => ({}));
    if (response.ok && result.paymentUrl) { window.location.assign(result.paymentUrl); return; }
    setBusy(false); setError(result.error || "No pudimos iniciar el pago.");
  }
  return <><button type="button" className="admin-primary" onClick={pay} disabled={busy}>{busy ? "Abriendo Mercado Pago…" : label}</button>{error && <p className="cart-error" role="alert">{error}</p>}</>;
}

/** Re-checks the order for a few seconds while the payment notification is still on its way. */
export function RefreshWhilePending({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    let runs = 0;
    const timer = window.setInterval(() => { runs += 1; router.refresh(); if (runs >= 8) window.clearInterval(timer); }, 4000);
    return () => window.clearInterval(timer);
  }, [active, router]);
  return null;
}
