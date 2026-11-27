"use client";

import { FormEvent, useState } from "react";
import { Mail } from "lucide-react";

export default function Newsletter() {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function subscribe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; setBusy(true); setStatus("");
    const data = new FormData(form);
    let response: Response;
    try { response = await fetch("/api/newsletter", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: data.get("name"), email: data.get("email"), consent: data.get("consent") === "on" }) }); }
    catch { setBusy(false); setStatus("Sin conexión. Revisa tu internet e inténtalo de nuevo."); return; }
    const result = await response.json().catch(() => ({})); setBusy(false);
    if (!response.ok) { setStatus(result.error || "No se pudo registrar."); return; }
    form.reset(); setStatus("Autorización registrada. Los correos estarán disponibles cuando habilitemos el servicio.");
  }
  return (
    <section aria-labelledby="boletin" data-on-ink className="bg-ink text-on-ink">
      <div className="container-page grid gap-8 py-12 md:py-14 lg:grid-cols-[1fr_1.1fr] lg:items-center">
        <div className="flex gap-4">
          <Mail size={26} aria-hidden="true" className="mt-1 shrink-0 text-sand" />
          <div>
            <h2 id="boletin" className="text-heading text-on-ink">Recibe novedades y lecturas</h2>
            <p className="mt-2 max-w-md text-on-ink-muted">Te escribimos cuando llegan títulos nuevos o hay promociones. Sin saturar tu bandeja.</p>
          </div>
        </div>
        <form onSubmit={subscribe} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <label className="sr-only" htmlFor="nl-name">Tu nombre (opcional)</label>
          <input id="nl-name" name="name" type="text" maxLength={100} autoComplete="given-name" placeholder="Tu nombre (opcional)" className="h-12 min-w-0 rounded-control border border-transparent bg-surface px-4 text-base text-text placeholder:text-muted focus:border-sand focus:outline-none" />
          <label className="sr-only" htmlFor="nl-email">Tu correo electrónico</label>
          <input id="nl-email" name="email" type="email" required autoComplete="email" inputMode="email" placeholder="Tu correo electrónico" className="h-12 min-w-0 rounded-control border border-transparent bg-surface px-4 text-base text-text placeholder:text-muted focus:border-sand focus:outline-none" />
          <button disabled={busy} className="h-12 rounded-control bg-sand px-6 font-semibold text-ink transition-colors hover:bg-paper disabled:opacity-60">{busy ? "Guardando…" : "Suscribirme"}</button>
          <label className="flex items-start gap-3 text-sm leading-snug text-on-ink-muted sm:col-span-3"><input type="checkbox" name="consent" required className="mt-0.5 size-5 shrink-0 accent-sand" />Acepto que El Diván use mi correo para enviarme novedades y promociones. Puedo darme de baja cuando quiera.</label>
          {status && <p role="status" className="text-sm text-sand sm:col-span-3">{status}</p>}
        </form>
      </div>
    </section>
  );
}
