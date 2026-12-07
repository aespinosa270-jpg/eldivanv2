import type { MetadataRoute } from "next";
import { getCatalogBooks, getPublishedPosts } from "@/lib/admin-data";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const [books, posts] = await Promise.all([getCatalogBooks().catch(() => []), getPublishedPosts().catch(() => [])]);
  return [
    { url: base, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/catalogo`, changeFrequency: "daily", priority: 0.9 },
    { url: `${base}/noticias`, changeFrequency: "weekly", priority: 0.5 },
    { url: `${base}/nosotros`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/valores-mexicanos`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${base}/editoriales`, changeFrequency: "weekly", priority: 0.5 },
    { url: `${base}/contacto`, changeFrequency: "yearly", priority: 0.4 },
    ...books.map((book) => ({ url: `${base}/libro/${book.slug}`, changeFrequency: "weekly" as const, priority: 0.8 })),
    ...posts.map((post) => ({ url: `${base}/noticias/${post.slug}`, lastModified: post.updatedAt, priority: 0.4 })),
    { url: `${base}/aviso-de-privacidad` }, { url: `${base}/terminos-y-condiciones` }, { url: `${base}/politica-de-cookies` },
  ];
}
