import { availabilityRank } from "@/lib/format";
import BookShelf from "@/components/book-shelf";
import EditorialUpdates from "@/components/editorial-updates";
import ExploreTopics from "@/components/explore-topics";
import Hero from "@/components/hero";
import HomeIntro from "@/components/home-intro";
import PublisherCollage from "@/components/publisher-collage";
import { introScript } from "@/lib/intro";
import Newsletter from "@/components/newsletter";
import PromotionBanner from "@/components/promotion-banner";
import StoreShell from "@/components/store-shell";
import Testimonials from "@/components/testimonials";
import { getCatalogBooks, getPublishedPosts, getSiteSettings, getVisibleTestimonials } from "@/lib/admin-data";
import { catalogHref } from "@/lib/catalog-links";
import { byNewest } from "@/lib/novelty";

export const dynamic = "force-dynamic";

const childhood = ["Bebés y primera infancia", "Infancia", "Adolescencia"];

export default async function Home() {
  const [books, settings, posts, testimonials] = await Promise.all([getCatalogBooks(), getSiteSettings(), getPublishedPosts(), getVisibleTestimonials()]);
  const inStockFirst = [...books].sort((a, b) => availabilityRank(b) - availabilityRank(a));
  // Novedades automáticas: lo último que se dio de alta primero (getCatalogBooks ya apagó las marcas vencidas).
  const newBooks = inStockFirst.filter((book) => book.isNew).sort((a, b) => availabilityRank(b) - availabilityRank(a) || byNewest(a, b));
  const featured = inStockFirst.filter((book) => book.featured);
  const childhoodBooks = inStockFirst.filter((book) => book.lifeStages.some((stage) => childhood.includes(stage)));
  const heroBooks = [...featured, ...newBooks, ...inStockFirst].filter((book, index, all) => all.findIndex((other) => other.id === book.id) === index);

  return (
    <StoreShell>
      <script dangerouslySetInnerHTML={{ __html: introScript }} />
      <HomeIntro />
      <PromotionBanner promotion={settings.promotion} />
      <Hero settings={settings.hero} books={heroBooks} />
      <BookShelf id="novedades" title="Novedades" description="Lo más reciente en nuestros libreros." books={newBooks} href={catalogHref({ novedades: "1", orden: "novedades" })} carousel />
      <BookShelf id="seleccion" title="Selección El Diván" description="Lecturas que recomendamos para empezar." books={featured} href="/catalogo" linkLabel="Ver catálogo" />
      <ExploreTopics books={books} />
      <BookShelf id="infancia" title="Infancia y adolescencia" description="Clínica, desarrollo, vínculos y problemáticas actuales." books={childhoodBooks} href={catalogHref({ etapa: "Infancia" })} />
      <PublisherCollage books={books} />
      <EditorialUpdates posts={posts} />
      <Testimonials items={testimonials} />
      <Newsletter />
    </StoreShell>
  );
}
