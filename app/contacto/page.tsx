import type { Metadata } from "next";
import Link from "next/link";
import { Mail, MessageCircle } from "lucide-react";
import ContactForm from "@/components/contact-form";
import StoreShell from "@/components/store-shell";
import { contactInfo, socialLinks, whatsappLink } from "@/lib/store-info";

export const metadata: Metadata = {
  title: "Contacto",
  description: "Escríbenos sobre pedidos, facturación o disponibilidad de libros de psicoanálisis. Te respondemos por correo o WhatsApp.",
  alternates: { canonical: "/contacto" },
  openGraph: { type: "website", locale: "es_MX", siteName: "El Diván", url: "/contacto", title: "Contacto | El Diván, Mundo Psicoanalítico", images: ["/opengraph-image"] },
};

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ tema?: string }> }) {
  const { tema } = await searchParams;
  const contact = contactInfo(); const social = socialLinks();
  const whatsapp = whatsappLink("Hola, El Diván. Tengo una pregunta:");
  return (
    <StoreShell>
      <div className="container-page grid gap-10 py-10 md:py-14 lg:grid-cols-[1fr_20rem]">
        <div className="max-w-2xl">
          <p className="eyebrow !text-accent">Contacto</p>
          <h1 className="mt-2 text-title">Escríbenos</h1>
          <div className="ornament mt-4"><span /></div>
          <p className="mt-5 text-lg text-muted">¿Buscas un título, tienes una duda sobre tu pedido o necesitas factura? Déjanos tu mensaje y te respondemos por correo.</p>
          <div className="mt-8"><ContactForm defaultTopic={tema} /></div>
        </div>
        <aside className="grid content-start gap-4">
          {whatsapp && <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="flex items-start gap-3 rounded-card border border-line bg-surface p-5 shadow-card transition-colors hover:border-line-strong">
            <MessageCircle aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-success" />
            <span><b className="block text-ink">WhatsApp</b><span className="text-sm text-muted">{contact.phone} · la forma más rápida</span></span>
          </a>}
          {contact.email && <a href={`mailto:${contact.email}`} className="flex items-start gap-3 rounded-card border border-line bg-surface p-5 shadow-card transition-colors hover:border-line-strong">
            <Mail aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-accent" />
            <span className="min-w-0"><b className="block text-ink">Correo</b><span className="break-words text-sm text-muted">{contact.email}</span></span>
          </a>}
          {social.length > 0 && <div className="rounded-card border border-line bg-surface p-5">
            <b className="block text-ink">Síguenos</b>
            <ul className="mt-2 grid gap-1">{social.map((network) => <li key={network.key}><a href={network.url} target="_blank" rel="noopener noreferrer me" className="inline-flex min-h-11 items-center text-accent underline-offset-2 hover:underline">{network.label}{network.handle !== network.label ? ` · ${network.handle}` : ""}</a></li>)}</ul>
          </div>}
          <p className="text-sm text-muted">Antes de escribir, quizá tu respuesta ya está en <Link href="/ayuda" className="text-accent underline underline-offset-2">Ayuda</Link>: pagos, envíos, facturación y devoluciones.</p>
        </aside>
      </div>
    </StoreShell>
  );
}
