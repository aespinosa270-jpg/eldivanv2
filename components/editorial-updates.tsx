import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ContentPost } from "@/lib/admin-data";

const labels = { articulo: "Artículo", noticia: "Noticia", instagram: "Desde Instagram" };

export default function EditorialUpdates({ posts }: { posts: ContentPost[] }) {
  if (!posts.length) return null;
  return (
    <section aria-labelledby="lecturas" className="reveal py-14 md:py-20">
      <div className="container-page">
        <div className="flex items-end justify-between gap-6">
          <div>
            <p className="eyebrow">Del diván a tu biblioteca</p>
            <h2 id="lecturas" className="mt-1 text-title">Ideas y novedades</h2>
          </div>
          <Link href="/noticias" className="inline-flex min-h-11 items-center gap-1.5 text-[0.9375rem] font-semibold text-accent hover:underline">Ver todas<ArrowRight size={16} aria-hidden="true" /></Link>
        </div>
        <ul className="mt-8 grid gap-6 md:grid-cols-3">
          {posts.slice(0, 3).map((post) => (
            <li key={post.id} className="group relative flex flex-col rounded-card border border-line bg-surface p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-lift">
              <p className="eyebrow !text-accent">{labels[post.kind]}</p>
              <h3 className="mt-2 text-2xl leading-tight"><Link href={`/noticias/${post.slug}`} className="after:absolute after:inset-0 group-hover:underline">{post.title}</Link></h3>
              <p className="mt-2 line-clamp-3 text-muted">{post.excerpt}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
