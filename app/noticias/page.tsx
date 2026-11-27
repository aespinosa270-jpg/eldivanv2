import type { Metadata } from "next";
import Link from "next/link";
import StoreShell from "@/components/store-shell";
import { getPublishedPosts } from "@/lib/admin-data";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Noticias y lecturas", description: "Artículos, novedades editoriales y publicaciones seleccionadas de El Diván." };
const labels = { articulo: "Artículo", noticia: "Noticia", instagram: "Desde Instagram" };

export default async function NewsPage() {
  const posts = await getPublishedPosts();
  return (
    <StoreShell>
      <div className="container-page py-10 md:py-14">
        <header className="max-w-2xl">
          <p className="eyebrow">Ideas y actualidad</p>
          <h1 className="mt-1 text-title">Noticias y lecturas</h1>
          <p className="mt-3 text-lg text-text">Artículos, novedades editoriales y publicaciones seleccionadas de nuestra comunidad.</p>
        </header>
        {posts.length ? (
          <ul className="mt-10 grid gap-x-8 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
            {posts.map((post) => (
              <li key={post.id} className="group relative flex flex-col border-t-2 border-ink pt-4">
                <p className="eyebrow">{labels[post.kind]} · {formatDate(post.updatedAt)}</p>
                <h2 className="mt-2 text-2xl leading-tight"><Link href={`/noticias/${post.slug}`} className="after:absolute after:inset-0 group-hover:underline">{post.title}</Link></h2>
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
