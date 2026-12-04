"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";

/** "Pagar ahora": takes the customer to the order page, where the Mercado Pago form lives. */
export function PayOrderButton({ orderId, label = "Pagar ahora", size = "md", full = false }: { orderId: string; label?: string; size?: "md" | "lg"; full?: boolean }) {
  return <ButtonLink variant="accent" size={size} full={full} href={`/pedido/${encodeURIComponent(orderId)}#pago`}>{label}</ButtonLink>;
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
