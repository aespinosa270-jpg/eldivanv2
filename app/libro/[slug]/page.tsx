import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import StoreShell from "@/components/store-shell";
import BookGallery from "@/components/book-gallery";
import AddToCartButton from "@/components/add-to-cart-button";
import RestockForm from "@/components/restock-form";
import { getCatalogBooks } from "@/lib/admin-data";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const book = (await getCatalogBooks()).find((item) => item.slug === slug);
  if (!book) return {};
  return { title: book.title, description: book.description.slice(0, 160), alternates: { canonical: `/libro/${book.slug}` }, openGraph: { title: book.title, description: book.description.slice(0, 160), images: book.coverImage ? [book.coverImage] : undefined } };
}

export default async function BookPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const book = (await getCatalogBooks()).find((item) => item.slug === slug);
  if (!book) notFound();
  // Structured data so search engines can show price and availability.
  const jsonLd = JSON.stringify({ "@context": "https://schema.org", "@type": "Book", name: book.title, author: { "@type": "Person", name: book.author }, publisher: { "@type": "Organization", name: book.publisher }, datePublished: String(book.year), image: book.coverImage, offers: { "@type": "Offer", url: `${siteUrl()}/libro/${book.slug}`, priceCurrency: "MXN", price: book.price, availability: book.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock" } }).replace(/</g, "\\u003c");
  return <><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }}/><StoreShell className="flex-1 book-detail-page"><nav className="book-breadcrumb"><Link href="/">Inicio</Link> / <Link href="/catalogo">Catálogo</Link> / {book.title}</nav><section className="book-detail"><BookGallery book={book}/><div className="book-detail-info"><p className="admin-eyebrow">{book.publisher} · {book.year}</p><h1 className="editorial-serif">{book.title}</h1><p className="book-detail-author">Por {book.author}</p><p className="book-detail-description">{book.description}</p><div className="book-detail-tags">{[...book.lifeStages,...book.clinicalTopics,...book.theoreticalOrientations].map(tag=><span key={tag}>{tag}</span>)}</div></div><aside className="book-buy-box"><p className="admin-eyebrow">PRECIO</p><strong>${book.price.toLocaleString("es-MX")} <small>MXN</small></strong><p className={book.stock>0?"book-stock":"book-stock empty"}>{book.stock>0?`${book.stock} disponibles`:"Sin stock"}</p>{book.stock>0?<AddToCartButton bookId={book.id} title={book.title}/>:<RestockForm bookId={book.id} title={book.title}/>}</aside></section></StoreShell></>;
}
