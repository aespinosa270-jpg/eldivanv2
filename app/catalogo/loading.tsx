import StoreShell from "@/components/store-shell";
import { ProductCardSkeleton } from "@/components/product-card";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <StoreShell>
      <div className="container-page pb-16 pt-8 md:pt-12" aria-busy="true">
        <span className="sr-only" role="status">Cargando catálogo…</span>
        <Skeleton className="h-4 w-32" />
        <Skeleton className="mt-8 h-10 w-64" />
        <div className="mt-10 grid gap-8 lg:grid-cols-[16rem_1fr]">
          <div className="hidden gap-4 lg:grid lg:content-start">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-11 w-full" />)}</div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-3 xl:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <ProductCardSkeleton key={i} />)}</div>
        </div>
      </div>
    </StoreShell>
  );
}
