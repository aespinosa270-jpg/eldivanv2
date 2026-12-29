import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import BookGallery from "@/components/book-gallery";
import BookPurchase from "@/components/book-purchase";
import ProductCard from "@/components/product-card";
import Stars from "@/components/reviews/stars";
import BookReviews from "@/components/reviews/book-reviews";
import StoreShell from "@/components/store-shell";
import TrustStrip from "@/components/trust-strip";
import { Badge } from "@/components/ui/badge";
import { getApprovedReviews, getReviewerState, getStorefrontBooks } from "@/lib/admin-data";
import { getSignedInCustomer } from "@/lib/customer-auth";
import { ratingSummary } from "@/lib/reviews";
import { relatedBooks } from "@/lib/catalog";
import { catalogHref } from "@/lib/catalog-links";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

// Los metadatos y la página usan el mismo catálogo: una sola lectura por visita.
const loadBooks = cache(getStorefrontBooks);

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const book = (await loadBooks()).find((item) => item.slug === slug);
  if (!book) return {};
  return { title: book.title, description: book.description.slice(0, 160), alternates: { canonical: `/libro/${book.slug}` }, openGraph: { title: book.title, description: book.description.slice(0, 160), images: [book.coverImage || "/opengraph-image"] } };
}

export default async function BookPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const books = await loadBooks();
  const book = books.find((item) => item.slug === slug);
  if (!book) notFound();
  const related = relatedBooks(book, books);
  const customer = await getSignedInCustomer();
  const [reviews, reviewer] = await Promise.all([getApprovedReviews(book.id, customer?.email), customer ? getReviewerState(customer.email, book.id) : null]);
  const viewer = reviewer ? { signedIn: true as const, ...reviewer } : { signedIn: false as const };
  const rating = ratingSummary(reviews);
  const primaryTopic = book.theoreticalOrientations[0]
    ? { label: book.theoreticalOrientations[0], href: catalogHref({ corriente: book.theoreticalOrientations[0] }) }
    : book.clinicalTopics[0] ? { label: book.clinicalTopics[0], href: catalogHref({ tema: book.clinicalTopics[0] }) }
    : book.lifeStages[0] ? { label: book.lifeStages[0], href: catalogHref({ etapa: book.lifeStages[0] }) } : null;

  // Datos estructurados para que los buscadores muestren precio y disponibilidad.
  const jsonLd = JSON.stringify({ "@context": "https://schema.org", "@type": "Book", name: book.title, ...(book.author ? { author: { "@type": "Person", name: book.author } } : {}), ...(book.publisher ? { publisher: { "@type": "Organization", name: book.publisher } } : {}), ...(book.year ? { datePublished: String(book.year) } : {}), image: book.coverImage, ...(book.isbn ? { isbn: book.isbn } : {}), ...(book.pages ? { numberOfPages: book.pages } : {}), ...(book.language ? { inLanguage: book.language } : {}),
    // Solo reseñas reales y aprobadas; sin reseñas no se publica calificación.
    ...(rating ? { aggregateRating: { "@type": "AggregateRating", ratingValue: rating.average, reviewCount: rating.count, bestRating: 5, worstRating: 1 }, review: reviews.slice(0, 5).map((review) => ({ "@type": "Review", author: { "@type": "Person", name: review.displayName }, datePublished: review.createdAt.slice(0, 10), reviewBody: review.body, reviewRating: { "@type": "Rating", ratingValue: review.rating, bestRating: 5 } })) } : {}),
    offers: { "@type": "Offer", url: `${siteUrl()}/libro/${book.slug}`, priceCurrency: "MXN", price: book.price, availability: book.onDemand ? "https://schema.org/BackOrder" : book.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock" } }).replace(/</g, "\\u003c");

  const specs = [
    // Libros importados de Mercado Libre pueden llegar sin autor, editorial o año hasta que se completen.
    !book.author ? null : { label: "Autor", value: <Link href={catalogHref({ autor: book.author })} className="-my-3 inline-flex min-h-11 items-center text-accent underline-offset-2 hover:underline">{book.author}</Link> },
    !book.publisher ? null : { label: "Editorial", value: <Link href={catalogHref({ editorial: book.publisher })} className="-my-3 inline-flex min-h-11 items-center text-accent underline-offset-2 hover:underline">{book.publisher}</Link> },
    book.year ? { label: "Año", value: book.year } : null,
    book.pages ? { label: "Páginas", value: book.pages } : null,
    book.isbn ? { label: "ISBN", value: book.isbn } : null,
    book.language ? { label: "Idioma", value: book.language } : null,
  ].filter((spec) => spec !== null);
  const tags = [
    ...book.theoreticalOrientations.map((name) => ({ name, href: catalogHref({ corriente: name }) })),
    ...book.clinicalTopics.map((name) => ({ name, href: catalogHref({ tema: name }) })),
    ...book.lifeStages.map((name) => ({ name, href: catalogHref({ etapa: name }) })),
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <StoreShell className="flex-1 pb-28 lg:pb-0">
        <div className="container-page pt-6 md:pt-8">
          <nav aria-label="Ruta de navegación" className="text-sm text-muted">
            <ol className="flex flex-wrap items-center gap-x-1.5">
              <li><Link href="/" className="inline-flex min-h-11 items-center hover:text-ink hover:underline">Inicio</Link></li><li aria-hidden="true">/</li>
              <li><Link href="/catalogo" className="inline-flex min-h-11 items-center hover:text-ink hover:underline">Catálogo</Link></li><li aria-hidden="true">/</li>
              {primaryTopic && <><li><Link href={primaryTopic.href} className="inline-flex min-h-11 items-center hover:text-ink hover:underline">{primaryTopic.label}</Link></li><li aria-hidden="true">/</li></>}
              <li aria-current="page" className="line-clamp-1 py-3 text-text">{book.title}</li>
            </ol>
          </nav>
        </div>

        <article className="container-page grid gap-8 py-6 md:py-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
          <div className="lg:sticky lg:top-32 lg:self-start">
            <div className="rounded-[1.25rem] bg-[radial-gradient(110%_80%_at_50%_0%,var(--color-sand),var(--color-paper-2)_70%)] px-6 py-10 sm:px-10 sm:py-14">
              <BookGallery book={book} />
            </div>
          </div>

          <div className="grid content-start gap-8">
            <header className="grid gap-3">
              {book.isNew && <Badge tone="accent">Novedad</Badge>}
              <h1 className="text-display">{book.title}</h1>
              <p className="text-lg text-muted">
                {book.author && <Link href={catalogHref({ autor: book.author })} className="inline-flex min-h-11 items-center text-ink underline-offset-2 hover:underline">{book.author}</Link>}
                {book.author && (book.publisher || book.year > 0) && <span aria-hidden="true"> · </span>}{[book.publisher, book.year || null].filter(Boolean).join(", ")}
              </p>
              <a href="#resenas" className="inline-flex min-h-11 w-fit items-center gap-2 text-[0.9375rem] text-accent underline-offset-2 hover:underline">
                {rating ? <><Stars value={rating.average} size={18} /><span className="font-semibold text-ink">{rating.average.toLocaleString("es-MX")}</span>{rating.count} {rating.count === 1 ? "reseña" : "reseñas"}</> : "Escribe la primera reseña"}
              </a>
            </header>

            <div className="rounded-card border border-line bg-surface p-5 shadow-lift sm:p-7">
              <BookPurchase book={{ id: book.id, title: book.title, price: book.price, stock: book.stock, onDemand: book.onDemand }} />
              <div className="mt-6 border-t border-line pt-5"><TrustStrip compact /></div>
            </div>

            {book.description.trim() && <section aria-labelledby="sinopsis">
              <h2 id="sinopsis" className="text-heading flex items-center gap-3"><span aria-hidden="true" className="size-1.5 rotate-45 bg-accent" />Sinopsis</h2>
              <div className="mt-3 grid max-w-prose gap-4 text-[1.0625rem] leading-relaxed text-text">
                {book.description.split(/\n{2,}/).map((paragraph, index) => <p key={index} className="whitespace-pre-line">{paragraph}</p>)}
              </div>
            </section>}

            <section aria-labelledby="ficha">
              <h2 id="ficha" className="text-heading flex items-center gap-3"><span aria-hidden="true" className="size-1.5 rotate-45 bg-accent" />Ficha técnica</h2>
              <dl className="mt-3 grid max-w-xl divide-y divide-line border-y border-line">
                {specs.map((spec) => (
                  <div key={spec.label} className="grid grid-cols-[8rem_1fr] gap-4 py-3 text-[0.9375rem]">
                    <dt className="text-muted">{spec.label}</dt>
                    <dd className="text-text">{spec.value}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <BookReviews bookId={book.id} slug={book.slug} reviews={reviews} viewer={viewer} />

            {tags.length > 0 && (
              <section aria-labelledby="temas">
                <h2 id="temas" className="text-heading flex items-center gap-3"><span aria-hidden="true" className="size-1.5 rotate-45 bg-accent" />Temas</h2>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {tags.map((tag) => <li key={tag.href}><Link href={tag.href} className="inline-flex min-h-10 items-center rounded-full border border-line-strong/60 bg-surface px-4 text-[0.9375rem] text-ink transition-all hover:-translate-y-px hover:border-ink hover:shadow-card">{tag.name}</Link></li>)}
                </ul>
              </section>
            )}
          </div>
        </article>

        {related.length > 0 && (
          <section aria-labelledby="relacionados" className="border-t border-line bg-gradient-to-b from-paper-2/50 to-paper py-14 md:py-20">
            <div className="container-page">
              <h2 id="relacionados" className="text-title">También te puede interesar</h2>
              <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-4 lg:grid-cols-5">
                {related.map((item) => <li key={item.id}><ProductCard book={item} /></li>)}
              </ul>
            </div>
          </section>
        )}
      </StoreShell>
    </>
  );
}
