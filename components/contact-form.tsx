"use client";

import { FormEvent, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/field";
import { CONTACT_TOPICS, type ContactInput } from "@/lib/contact";

type Errors = Partial<Record<keyof ContactInput, string>>;

export default function ContactForm({ defaultTopic }: { defaultTopic?: string }) {
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget; const data = Object.fromEntries(new FormData(form));
    setBusy(true); setError(""); setErrors({});
    try {
      const response = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) { setErrors(result.fields || {}); setError(result.error || "No pudimos enviar tu mensaje."); return; }
      form.reset(); setSent(true);
    } catch { setError("Sin conexión. Revisa tu internet e inténtalo de nuevo."); }
    finally { setBusy(false); }
  }

  if (sent) return (
    <div role="status" className="grid justify-items-start gap-3 rounded-card border border-success/30 bg-success-soft p-6">
      <CheckCircle2 aria-hidden="true" className="size-8 text-success" />
      <p className="font-serif text-xl text-ink">Recibimos tu mensaje</p>
      <p className="text-text">Te responderemos al correo que nos dejaste. Si es urgente, escríbenos por WhatsApp.</p>
      <Button variant="secondary" onClick={() => setSent(false)}>Enviar otro mensaje</Button>
    </div>
  );

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
      <Input label="Nombre" name="name" autoComplete="name" required maxLength={100} error={errors.name} />
      <Input label="Correo electrónico" name="email" type="email" inputMode="email" autoComplete="email" required maxLength={254} error={errors.email} />
      <Select label="Tema" name="topic" defaultValue={CONTACT_TOPICS.includes(defaultTopic as never) ? defaultTopic : CONTACT_TOPICS[0]} error={errors.topic}>
        {CONTACT_TOPICS.map((topic) => <option key={topic}>{topic}</option>)}
      </Select>
      <Input label="Número de pedido" name="order" optional maxLength={40} placeholder="Ej. ED-1048" error={errors.order} />
      <Textarea label="Mensaje" name="message" required rows={6} maxLength={4000} className="sm:col-span-2" error={errors.message} />
      {/* Campo trampa para robots: oculto para personas y lectores de pantalla. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden"><label>No llenar<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <p className="text-sm text-muted sm:col-span-2">Usamos tus datos solo para responderte. Consulta el <a href="/aviso-de-privacidad" className="text-accent underline underline-offset-2">aviso de privacidad</a>.</p>
      {error && <p role="alert" className="rounded-control bg-danger-soft p-3 text-sm text-danger sm:col-span-2">{error}</p>}
      <div className="sm:col-span-2"><Button type="submit" disabled={busy}>{busy ? "Enviando…" : "Enviar mensaje"}</Button></div>
    </form>
  );
}
