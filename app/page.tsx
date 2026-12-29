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
import { getStorefrontBooks, getPublishedPosts, getSiteSettings, getVisibleTestimonials } from "@/lib/admin-data";
import { catalogHref } from "@/lib/catalog-links";
import { homeShelves } from "@/lib/home-shelves";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [books, settings, posts, testimonials] = await Promise.all([getStorefrontBooks(), getSiteSettings(), getPublishedPosts(), getVisibleTestimonials()]);
  const { hero, news, selection, currents, kids, orderable } = homeShelves(books);

  return (
    <StoreShell>
      <script dangerouslySetInnerHTML={{ __html: introScript }} />
      <HomeIntro />
      <PromotionBanner promotion={settings.promotion} />
      <Hero settings={settings.hero} books={hero} available={orderable} />
      <BookShelf id={news.id} title={news.title} description={news.description} books={news.books} href={catalogHref(news.params)} carousel />
      <BookShelf id={selection.id} title={selection.title} description={selection.description} books={selection.books} href="/catalogo" linkLabel="Ver catálogo" carousel />
      <ExploreTopics books={books} />
      {currents.map((shelf) => <BookShelf key={shelf.id} id={shelf.id} title={shelf.title} description={shelf.description} books={shelf.books} href={catalogHref(shelf.params)} carousel />)}
      <BookShelf id={kids.id} title={kids.title} description={kids.description} books={kids.books} href={catalogHref(kids.params)} carousel />
      <PublisherCollage books={books} />
      <EditorialUpdates posts={posts} />
      <Testimonials items={testimonials} />
      <Newsletter />
    </StoreShell>
  );
}
