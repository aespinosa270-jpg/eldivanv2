import StoreShell from "@/components/store-shell";
import { ButtonLink } from "@/components/ui/button";

export default function BookNotFound() {
  return (
    <StoreShell>
      <div className="container-page grid justify-items-center gap-4 py-24 text-center">
        <p className="eyebrow">Error 404</p>
        <h1 className="text-title">No encontramos este libro</h1>
        <p className="max-w-md text-muted">Puede que el enlace esté mal escrito o que el título ya no esté en el catálogo.</p>
        <div className="flex flex-wrap justify-center gap-3"><ButtonLink href="/catalogo">Ir al catálogo</ButtonLink><ButtonLink href="/" variant="secondary">Volver al inicio</ButtonLink></div>
      </div>
    </StoreShell>
  );
}
