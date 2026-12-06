import type { Metadata } from "next";
import Link from "next/link";
import StoreShell from "@/components/store-shell";
import { getPublishedPosts } from "@/lib/admin-data";
import { formatDate } from "@/lib/format";
import { socialLinks } from "@/lib/store-info";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Noticias y lecturas", description: "Artículos, novedades editoriales y publicaciones seleccionadas de El Diván." };
const labels = { articulo: "Artículo", noticia: "Noticia", instagram: "Desde Instagram" };

export default async function NewsPage() {
  const posts = await getPublishedPosts();
  const instagram = socialLinks().find((network) => network.key === "instagram");
  return (
    <StoreShell>
      <header className="border-b border-line bg-gradient-to-b from-paper-2/70 to-paper">
        <div className="container-page max-w-none py-12 md:py-16">
          <p className="eyebrow !text-accent">Ideas y actualidad</p>
          <h1 className="mt-2 text-display">Noticias y lecturas</h1>
          <div className="ornament mt-6 max-w-xs"><span /></div>
          <p className="mt-5 max-w-2xl text-lg text-text">Artículos, novedades editoriales y publicaciones seleccionadas de nuestra comunidad.</p>
          {instagram && <a href={instagram.url} target="_blank" rel="noopener noreferrer me" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-control border border-line-strong/60 bg-surface px-4 font-semibold text-ink transition-colors hover:border-ink">Síguenos en Instagram{instagram.handle !== instagram.label ? <span className="font-normal text-muted">{instagram.handle}</span> : null}</a>}
        </div>
      </header>
      <div className="container-page py-10 md:py-14">
        {posts.length ? (
          <ul className="mt-10 grid gap-x-8 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
            {posts.map((post) => (
              <li key={post.id} className="group relative flex flex-col rounded-card border border-line bg-surface p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-lift">
                <p className="eyebrow"><span className="text-accent">{labels[post.kind]}</span> · {formatDate(post.updatedAt)}</p>
                <h2 className="mt-2 text-2xl leading-tight"><Link href={`/noticias/${post.slug}`} className="after:absolute after:inset-0 transition-colors group-hover:text-accent">{post.title}</Link></h2>
                <p className="mt-2 text-muted">{post.excerpt}</p>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-10 rounded-card border border-dashed border-line-strong p-10 text-center">
            <p className="font-serif text-2xl text-ink">Muy pronto, nuevas lecturas</p>
            <p className="mt-2 text-muted">Estamos preparando artículos, novedades y noticias editoriales.</p>
          </div>
        )}
      </div>
    </StoreShell>
  );
}
