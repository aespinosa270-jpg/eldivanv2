import Header from "@/components/header";
import Footer from "@/components/footer";

export const metadata = { title: "Recuperar contraseña | El Diván", robots: { index: false } };

export default async function RecoverPage({ searchParams }: { searchParams: Promise<{ enviado?: string }> }) {
  const { enviado } = await searchParams;
  return <><Header/><main className="min-h-[70vh] bg-[#F7F3EC] py-9"><div className="page-shell"><section className="customer-login-card">
    <p className="admin-eyebrow">EL DIVÁN · MI CUENTA</p><h1 className="editorial-serif">Recuperar contraseña</h1>
    {enviado ? <p className="customer-login-copy">Si ese correo tiene una cuenta, te enviamos un enlace para crear una contraseña nueva. Revisa también tu carpeta de spam; el enlace funciona 1 hora.</p> : <>
      <p className="customer-login-copy">Escribe el correo de tu cuenta y te enviaremos un enlace para restablecerla.</p>
      <form action="/api/account/password/forgot" method="post" className="customer-form"><label>Correo electrónico<input name="email" type="email" required maxLength={254} autoComplete="email"/></label><button className="admin-primary">Enviar enlace</button></form></>}
    <a className="customer-mode-toggle" href="/cuenta">Volver a iniciar sesión</a>
  </section></div></main><Footer/></>;
}
