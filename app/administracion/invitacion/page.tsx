import Link from "next/link";
import { ArrowLeft, UserPlus } from "lucide-react";
import { peekAdminInvite } from "@/lib/admin-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Invitación al panel", robots: { index: false, follow: false } };

export default async function AdminInvitationPage({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { token = "", error } = await searchParams;
  const invite = token ? await peekAdminInvite(token) : null;
  return <main className="admin-login"><section className="admin-login-card">
    <Link href="/" className="admin-back"><ArrowLeft size={16}/> Volver a la tienda</Link>
    <div className="admin-login-mark"><UserPlus size={22}/></div>
    <p className="admin-eyebrow">EL DIVÁN · ACCESO PRIVADO</p>
    <h1 className="editorial-serif">Crea tu cuenta</h1>
    {!invite ? <>
      <p className="admin-error" role="alert">Esta invitación ya se usó, se canceló o venció. Pide a la administración un enlace nuevo.</p>
      <p className="admin-login-note"><Link href="/administracion">Ir a iniciar sesión</Link></p>
    </> : <>
      <p className="admin-muted">Te invitaron a administrar la tienda. Elige tu usuario y contraseña; con ellos entrarás en <b>/administracion</b>.</p>
      {error && <p className="admin-error" role="alert">{error.slice(0, 200)}</p>}
      <form action="/api/admin/invitation" method="post" className="admin-login-form">
        <input type="hidden" name="token" value={token} />
        <label>Nombre<input name="name" defaultValue={invite.name} maxLength={80} autoComplete="name" required /></label>
        <label>Usuario<input name="username" autoComplete="username" required minLength={3} maxLength={32} pattern="[a-z0-9][a-z0-9._\-]{2,31}" title="De 3 a 32 caracteres: minúsculas, números, punto, guion o guion bajo" autoCapitalize="none" spellCheck={false} /></label>
        <label>Contraseña<input name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={200} /></label>
        <label>Repite la contraseña<input name="confirm" type="password" autoComplete="new-password" required minLength={10} maxLength={200} /></label>
        <button className="admin-primary">Crear cuenta y entrar <span>→</span></button>
      </form>
      <p className="admin-login-note">El enlace sirve una sola vez y vence el {new Intl.DateTimeFormat("es-MX", { dateStyle: "long", timeZone: "America/Mexico_City" }).format(new Date(invite.expiresAt))}.</p>
    </>}
  </section></main>;
}
