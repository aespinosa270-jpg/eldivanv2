import type { Metadata } from "next";
import Link from "next/link";
import StoreShell from "@/components/store-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { peekPasswordReset } from "@/lib/admin-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Nueva contraseña", robots: { index: false } };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { token = "", error } = await searchParams;
  const valid = token.length > 20 && await peekPasswordReset(token);
  const message = error === "corta" ? "La contraseña debe tener al menos 12 caracteres." : error === "limite" ? "Demasiados intentos. Espera un momento." : error === "invalido" ? "El enlace ya no es válido." : "";
  return (
    <StoreShell>
      <div className="container-page grid max-w-md gap-6 py-10 md:py-14">
        <div>
          <p className="eyebrow">Mi cuenta</p>
          <h1 className="mt-1 text-title">Nueva contraseña</h1>
        </div>
        {message && <p role="alert" className="rounded-control bg-danger-soft p-3 text-sm font-medium text-danger">{message}</p>}
        {valid ? (
          <form action="/api/account/password/reset" method="post" className="grid gap-4 rounded-card border border-line bg-surface p-5 sm:p-6">
            <input type="hidden" name="token" value={token} />
            <Input label="Nueva contraseña" name="password" type="password" required minLength={12} maxLength={200} autoComplete="new-password" hint="Usa al menos 12 caracteres. Al guardar se cerrará tu sesión en los demás dispositivos." />
            <Button type="submit" size="lg" full>Guardar contraseña</Button>
          </form>
        ) : (
          <p className="rounded-card border border-line bg-surface p-5 text-text">Este enlace venció o ya se usó. Solicita uno nuevo y revisa tu correo.</p>
        )}
        <Link href="/cuenta/recuperar" className="inline-flex min-h-11 items-center justify-self-center font-medium text-accent hover:underline">Solicitar otro enlace</Link>
      </div>
    </StoreShell>
  );
}
