import Header from "@/components/header";
import Footer from "@/components/footer";
import { peekPasswordReset } from "@/lib/admin-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Nueva contraseña | El Diván", robots: { index: false } };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { token = "", error } = await searchParams;
  const valid = token.length > 20 && await peekPasswordReset(token);
  const message = error === "corta" ? "La contraseña debe tener al menos 12 caracteres." : error === "limite" ? "Demasiados intentos. Espera un momento." : error === "invalido" ? "El enlace ya no es válido." : "";
  return <><Header/><main className="min-h-[70vh] bg-[#F7F3EC] py-9"><div className="page-shell"><section className="customer-login-card">
    <p className="admin-eyebrow">EL DIVÁN · MI CUENTA</p><h1 className="editorial-serif">Nueva contraseña</h1>
    {message && <p className="admin-error" role="alert">{message}</p>}
    {valid ? <form action="/api/account/password/reset" method="post" className="customer-form"><input type="hidden" name="token" value={token}/><label>Nueva contraseña<input name="password" type="password" required minLength={12} maxLength={200} autoComplete="new-password"/><small>Usa al menos 12 caracteres. Al guardar, se cerrará tu sesión en los demás dispositivos.</small></label><button className="admin-primary">Guardar contraseña</button></form>
      : <p className="customer-login-copy">Este enlace venció o ya se usó. Solicita uno nuevo.</p>}
    <a className="customer-mode-toggle" href="/cuenta/recuperar">Solicitar otro enlace</a>
  </section></div></main><Footer/></>;
}
