import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { notFound } from "next/navigation";
import StoreShell from "@/components/store-shell";
import { getPublishedPost } from "@/lib/admin-data";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const post = await getPublishedPost((await params).slug);
  return post ? { title: post.title, description: post.excerpt.slice(0, 160) } : {};
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getPublishedPost(slug);
  if (!post) notFound();
  return (
    <StoreShell>
      <article className="container-page max-w-2xl py-10 md:py-14">
        <Link href="/noticias" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-accent hover:underline"><ArrowLeft size={16} aria-hidden="true" /> Todas las noticias</Link>
        <p className="eyebrow mt-6">{post.kind === "articulo" ? "Artículo" : post.kind === "noticia" ? "Noticia" : "Desde Instagram"} · {formatDate(post.updatedAt)}</p>
        <h1 className="mt-2 text-title">{post.title}</h1>
        <p className="mt-4 border-b border-line pb-6 text-xl leading-relaxed text-muted">{post.excerpt}</p>
        <div className="mt-6 grid gap-5 text-[1.0625rem] leading-[1.8] text-text">
          {post.content.split(/\n{2,}/).map((paragraph, index) => <p key={index} className="whitespace-pre-line">{paragraph}</p>)}
        </div>
        {post.kind === "instagram" && post.sourceUrl && (
          <a className="mt-8 inline-flex min-h-11 items-center gap-2 font-medium text-accent hover:underline" href={post.sourceUrl} target="_blank" rel="noreferrer">Abrir publicación en Instagram <ExternalLink size={15} aria-hidden="true" /><span className="sr-only">(se abre en otra pestaña)</span></a>
        )}
      </article>
    </StoreShell>
  );
}
