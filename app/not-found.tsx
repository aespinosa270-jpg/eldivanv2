import StoreShell from "@/components/store-shell";
import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <StoreShell>
      <div className="container-page grid justify-items-center gap-4 py-24 text-center md:py-32">
        <p aria-hidden="true" className="font-serif text-[8rem] leading-none text-sand md:text-[11rem]">404</p>
        <p className="eyebrow !text-accent">Página no encontrada</p>
        <h1 className="text-title">No encontramos esta página</h1>
        <p className="max-w-md text-muted">Puede que el enlace esté mal escrito o que la página ya no exista.</p>
        <div className="flex flex-wrap justify-center gap-3"><ButtonLink href="/catalogo">Ir al catálogo</ButtonLink><ButtonLink href="/" variant="secondary">Volver al inicio</ButtonLink></div>
      </div>
    </StoreShell>
  );
}
