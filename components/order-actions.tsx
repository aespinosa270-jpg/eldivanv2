"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

/** "Pagar ahora" button for an order that still waits for payment. */
export function PayOrderButton({ orderId, label = "Pagar ahora", size = "md", full = false }: { orderId: string; label?: string; size?: "md" | "lg"; full?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function pay() {
    setBusy(true); setError("");
    let response: Response;
    try { response = await fetch("/api/account/orders/pay", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId }) }); }
    catch { setBusy(false); setError("Sin conexión. Revisa tu internet e inténtalo de nuevo."); return; }
    const result = await response.json().catch(() => ({}));
    if (response.ok && result.paymentUrl) { window.location.assign(result.paymentUrl); return; }
    setBusy(false); setError(result.error || "No pudimos iniciar el pago.");
  }
  return <div className={full ? "grid gap-2" : "grid gap-2 justify-items-start"}><Button variant="accent" size={size} full={full} onClick={pay} disabled={busy}>{busy ? "Abriendo Mercado Pago…" : label}</Button>{error && <p className="text-sm font-medium text-danger" role="alert">{error}</p>}</div>;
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
