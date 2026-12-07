"use client";

import Link from "next/link";
import { Button, buttonClass } from "@/components/ui/button";

/** Error inesperado o falla de red al cargar una página de la tienda. */
export default function ErrorPage({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main id="contenido" className="container-page grid min-h-[60dvh] content-center justify-items-center gap-4 py-20 text-center">
      <p className="eyebrow">Algo salió mal</p>
      <h1 className="text-title">No pudimos cargar esta página</h1>
      <p className="max-w-md text-muted">Puede ser un problema de conexión. Tu carrito sigue guardado en este dispositivo.</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button onClick={() => retry()}>Intentar de nuevo</Button>
        <Link href="/" className={buttonClass({ variant: "secondary" })}>Ir al inicio</Link>
      </div>
    </main>
  );
}
