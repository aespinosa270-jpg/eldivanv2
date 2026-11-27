import type { Metadata } from "next";
import Link from "next/link";
import StoreShell from "@/components/store-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";

export const metadata: Metadata = { title: "Recuperar contraseña", robots: { index: false } };

export default async function RecoverPage({ searchParams }: { searchParams: Promise<{ enviado?: string }> }) {
  const { enviado } = await searchParams;
  return (
    <StoreShell>
      <div className="container-page grid max-w-md gap-6 py-10 md:py-14">
        <div>
          <p className="eyebrow">Mi cuenta</p>
          <h1 className="mt-1 text-title">Recuperar contraseña</h1>
        </div>
        {enviado ? (
          <p role="status" className="rounded-card border border-line bg-surface p-5 text-text">Si ese correo tiene una cuenta, te enviamos un enlace para crear una contraseña nueva. Revisa también tu carpeta de spam; el enlace funciona durante 1 hora.</p>
        ) : (
          <form action="/api/account/password/forgot" method="post" className="grid gap-4 rounded-card border border-line bg-surface p-5 sm:p-6">
            <p className="text-text">Escribe el correo de tu cuenta y te enviaremos un enlace para restablecerla.</p>
            <Input label="Correo electrónico" name="email" type="email" required maxLength={254} autoComplete="email" inputMode="email" />
            <Button type="submit" size="lg" full>Enviar enlace</Button>
          </form>
        )}
        <Link href="/cuenta" className="inline-flex min-h-11 items-center justify-self-center font-medium text-accent hover:underline">Volver a iniciar sesión</Link>
      </div>
    </StoreShell>
  );
}
