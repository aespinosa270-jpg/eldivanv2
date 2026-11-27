"use client";

import { useState } from "react";
import { Bell, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/field";

/** "Avísame cuando llegue": registra la solicitud en /api/restock (flujo existente). */
export default function RestockForm({ bookId, title, full = false, size = "md", short = false }: { bookId: string; title: string; full?: boolean; size?: "sm" | "md" | "lg"; short?: boolean }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/restock", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: form.get("name"), email: form.get("email"), bookId }) });
      const result = await response.json().catch(() => ({}));
      if (response.ok) setDone(true);
      else setError(result.error || "No pudimos registrar tu solicitud. Inténtalo de nuevo.");
    } catch {
      setError("Sin conexión. Revisa tu internet e inténtalo de nuevo.");
    }
    setBusy(false);
  }

  return (
    <>
      <Button variant="secondary" size={size} full={full} onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Bell size={17} aria-hidden="true" /> {short ? <>Avísame<span className="sr-only"> cuando llegue</span></> : "Avísame cuando llegue"}<span className="sr-only">: {title}</span>
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={done ? "Listo, te avisaremos" : "Avísame cuando llegue"} description={done ? undefined : <>Te escribiremos en cuanto <cite className="not-italic font-medium text-text">{title}</cite> vuelva a estar disponible. Solo usamos tu correo para este aviso.</>}>
        {done ? (
          <div className="grid gap-4">
            <p className="flex items-start gap-2 text-text"><CheckCircle2 size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-success" /> Recibirás un correo cuando <span className="font-medium">{title}</span> esté de vuelta.</p>
            <Button onClick={() => setOpen(false)}>Entendido</Button>
          </div>
        ) : (
          <form onSubmit={submit} className="grid gap-4" noValidate={false}>
            <Input label="Tu nombre" name="name" required minLength={2} maxLength={100} autoComplete="name" data-autofocus />
            <Input label="Tu correo" name="email" type="email" required maxLength={254} autoComplete="email" inputMode="email" />
            {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
            <Button type="submit" disabled={busy}>{busy ? "Guardando…" : "Avisarme"}</Button>
          </form>
        )}
      </Dialog>
    </>
  );
}
