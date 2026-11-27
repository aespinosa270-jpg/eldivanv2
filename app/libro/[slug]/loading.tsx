import StoreShell from "@/components/store-shell";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <StoreShell>
      <div aria-busy="true" className="container-page grid gap-10 py-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <span className="sr-only" role="status">Cargando libro…</span>
        <Skeleton className="mx-auto aspect-[2/3] w-full max-w-[26rem]" />
        <div className="grid content-start gap-4">
          <Skeleton className="h-10 w-4/5" />
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="mt-4 h-44 w-full" />
          <Skeleton className="mt-4 h-4 w-full" />
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      </div>
    </StoreShell>
  );
}
