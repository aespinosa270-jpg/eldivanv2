import type { Metadata } from "next";
import Image from "next/image";
import StoreShell from "@/components/store-shell";
import PullQuote from "@/components/nosotros/pull-quote";
import SectionTitle from "@/components/nosotros/section-title";
import Star from "@/components/nosotros/star";
import ValueCard from "@/components/nosotros/value-card";
import WaveDecoration from "@/components/nosotros/wave-decoration";
import { ButtonLink } from "@/components/ui/button";
import { nosotros as content } from "@/content/nosotros";
import { siteUrl } from "@/lib/site";

// Página estática; se regenera cada 5 minutos para que la franja de promociones del encabezado no quede desfasada.
export const revalidate = 300;

const ogTitle = "Nosotros | El Diván, Mundo Psicoanalítico";

export const metadata: Metadata = {
  title: content.seo.title,
  description: content.seo.description,
  alternates: { canonical: "/nosotros" },
  openGraph: {
    type: "website", locale: "es_MX", siteName: "El Diván", url: "/nosotros", title: ogTitle, description: content.seo.description,
    images: [{ url: "/logo-el-divan.png", width: 2172, height: 724, alt: "El Diván, Mundo Psicoanalítico" }],
  },
  twitter: { card: "summary_large_image", title: ogTitle, description: content.seo.description, images: ["/logo-el-divan.png"] },
};

const initials = (name: string) => name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();

function jsonLd() {
  const base = siteUrl();
  const founder = content.team.members[0];
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BookStore",
    "@id": `${base}/#organizacion`,
    name: "El Diván, Mundo Psicoanalítico",
    alternateName: "El Diván",
    url: base,
    logo: `${base}/logo-el-divan.png`,
    image: `${base}/logo-el-divan.png`,
    description: content.about.paragraphs.join(" "),
    slogan: content.vision.text,
    areaServed: { "@type": "Country", name: "México" },
    knowsAbout: ["Psicoanálisis", "Humanidades", "Literatura psicoanalítica"],
    ...(founder ? { founder: { "@type": "Person", name: founder.name, jobTitle: founder.role } } : {}),
  }).replace(/</g, "\\u003c");
}

export default function NosotrosPage() {
  const { about, mission, vision, values, physicalBook, community, publishers, team, cta } = content;
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd() }} />
      <StoreShell className="flex-1 bg-white">
        {/* 1. Sobre nosotros */}
        <section aria-labelledby="sobre-nosotros" className="relative overflow-hidden">
          <WaveDecoration corner="top-right" />
          <div className="container-page relative grid items-center gap-10 py-14 md:grid-cols-[1.25fr_1fr] md:py-20 lg:gap-16 lg:py-24">
            <div className="reveal">
              <SectionTitle id="sobre-nosotros" as="h1" eyebrow={about.eyebrow}>{about.title}</SectionTitle>
              <div className="mt-8 grid max-w-2xl gap-4 text-[1.0625rem] leading-relaxed text-text sm:text-lg">
                {about.paragraphs.map((paragraph, index) => (
                  <p key={index} className={index === 0 ? "text-xl font-medium leading-snug text-ink sm:text-[1.375rem]" : undefined}>{paragraph}</p>
                ))}
              </div>
            </div>
            <div className="reveal mx-auto w-full max-w-md">
              <div className="overflow-hidden rounded-card bg-ink shadow-raised ring-1 ring-gold/40">
                <Image src="/logo-el-divan.png" alt="El Diván, Mundo Psicoanalítico: diván rojo sobre un libro abierto" width={2172} height={724} sizes="(min-width: 768px) 28rem, 100vw" priority className="h-auto w-full" />
              </div>
            </div>
          </div>
        </section>

        {/* 2 y 3. Misión y visión */}
        <div className="border-y border-line bg-paper/60">
          <div className="container-page grid gap-12 py-16 md:grid-cols-2 md:gap-16 md:py-24">
            <section aria-labelledby="mision" className="reveal">
              <SectionTitle id="mision">{mission.title}</SectionTitle>
              <ul className="mt-8 grid gap-5">
                {mission.items.map((item) => (
                  <li key={item} className="flex gap-3 text-[1.0625rem] leading-relaxed text-text">
                    <Star className="mt-1.5 size-3.5 shrink-0 text-gold" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
            <section aria-labelledby="vision" className="reveal">
              <SectionTitle id="vision">{vision.title}</SectionTitle>
              <p className="mt-8 text-xl font-medium leading-snug text-ink sm:text-[1.375rem]">{vision.text}</p>
            </section>
            <div className="reveal md:col-span-2">
              <PullQuote>{vision.quote}</PullQuote>
            </div>
          </div>
        </div>

        {/* 4. Valores */}
        <section aria-labelledby="valores" className="container-page py-16 md:py-24">
          <SectionTitle id="valores" align="center" className="reveal">{values.title}</SectionTitle>
          <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {values.items.map((value) => <li key={value.title} className="reveal"><ValueCard title={value.title} text={value.text} /></li>)}
          </ul>
        </section>

        {/* 5. El valor de un libro físico */}
        <section aria-labelledby="libro-fisico" className="relative overflow-hidden border-y border-line bg-paper/60">
          <WaveDecoration corner="bottom-right" className="!w-28 sm:!w-36 lg:!w-48" />
          <div className="container-page relative py-16 md:py-24">
            <div className="reveal max-w-3xl">
              <SectionTitle id="libro-fisico">{physicalBook.title}</SectionTitle>
              <p className="mt-6 text-xl font-medium text-ink">{physicalBook.intro}</p>
            </div>
            <ol className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {physicalBook.items.map((item, index) => <li key={item.title} className="reveal"><ValueCard title={item.title} text={item.text} index={index + 1} /></li>)}
            </ol>
          </div>
        </section>

        {/* 6. Compromiso con la comunidad */}
        <section aria-labelledby="comunidad" className="container-page py-16 md:py-24">
          <div className="reveal mx-auto max-w-3xl">
            <SectionTitle id="comunidad">{community.title}</SectionTitle>
            <div className="mt-8 grid gap-5 border-l-2 border-gold pl-5 text-[1.0625rem] leading-relaxed text-text sm:pl-8 sm:text-lg">
              {community.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
            </div>
          </div>
        </section>

        {/* 7. Alianzas editoriales */}
        <section aria-labelledby="editoriales" className="border-y border-line bg-paper/60">
          <div className="container-page py-16 md:py-24">
            <div className="reveal mx-auto max-w-3xl text-center">
              <SectionTitle id="editoriales" align="center">{publishers.title}</SectionTitle>
              <p className="mt-8 text-[1.0625rem] leading-relaxed text-text sm:text-lg">{publishers.intro}</p>
            </div>
            <ul aria-label="Editoriales con las que trabajamos" className="reveal mx-auto mt-10 flex max-w-5xl flex-wrap items-center justify-center gap-x-2 gap-y-3">
              {publishers.names.map((name, index) => (
                <li key={name} className="flex items-center gap-2">
                  {index > 0 && <Star className="size-2.5 text-gold" />}
                  <span className="px-1 font-serif text-xl italic text-ink sm:text-2xl">{name}</span>
                </li>
              ))}
            </ul>
            <p className="reveal mx-auto mt-10 max-w-3xl text-center text-[1.0625rem] leading-relaxed text-text sm:text-lg">{publishers.closing}</p>
          </div>
        </section>

        {/* 8. El equipo */}
        <section aria-labelledby="equipo" className="container-page py-16 md:py-24">
          <SectionTitle id="equipo" className="reveal">{team.title}</SectionTitle>
          <div className="mt-10 grid gap-10">
            {team.members.map((member) => (
              <article key={member.name} className="reveal grid items-start gap-8 rounded-card border border-line bg-white p-6 shadow-card sm:p-8 md:grid-cols-[16rem_1fr] md:gap-10 lg:p-10">
                <div className="relative mx-auto aspect-[4/5] w-full max-w-[16rem] overflow-hidden rounded-card bg-ink ring-1 ring-gold/40">
                  {member.photo ? (
                    <Image src={member.photo.src} alt={member.photo.alt} width={member.photo.width} height={member.photo.height} sizes="16rem" className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full place-items-center" role="img" aria-label={`Fotografía de ${member.name} próximamente`}>
                      <span aria-hidden="true" className="font-serif text-6xl text-gold">{initials(member.name)}</span>
                    </div>
                  )}
                </div>
                <div>
                  <h3 className="font-sans text-2xl font-bold tracking-tight text-ink">{member.name}</h3>
                  <p className="mt-1 text-sm font-semibold uppercase tracking-[0.12em] text-accent">{member.role}</p>
                  <p className="mt-5 text-[1.0625rem] leading-relaxed text-text">{member.bio}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* 9. Llamado final */}
        <section aria-labelledby="cta-catalogo" data-on-ink className="grain relative overflow-hidden bg-ink text-on-ink">
          <WaveDecoration corner="bottom-left" tone="on-ink" />
          <WaveDecoration corner="top-right" tone="on-ink" />
          <div className="container-page relative grid justify-items-center gap-6 py-16 text-center md:py-20">
            <h2 id="cta-catalogo" className="reveal max-w-2xl font-sans text-heading font-bold !text-on-ink">{cta.text}</h2>
            <ButtonLink href={cta.href} variant="on-ink" size="lg" className="reveal">{cta.label}</ButtonLink>
          </div>
        </section>
      </StoreShell>
    </>
  );
}
