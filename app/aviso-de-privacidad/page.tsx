import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/legal-page";
import { legalInfo } from "@/lib/store-info";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Aviso de privacidad",
  description: "Qué datos personales trata El Diván, para qué los usa, con quién los comparte y cómo ejercer tus derechos ARCO.",
  alternates: { canonical: "/aviso-de-privacidad" },
};

const link = "text-accent underline";

export default function PrivacyNoticePage() {
  const legal = legalInfo();
  const write = legal.privacyEmail
    ? <>escribe a <a className={link} href={`mailto:${legal.privacyEmail}`}>{legal.privacyEmail}</a> o usa el <Link className={link} href="/contacto">formulario de contacto</Link></>
    : <>usa el <Link className={link} href="/contacto">formulario de contacto</Link></>;
  return (
    <LegalPage
      title="Aviso de privacidad"
      intro="Este aviso explica qué datos personales tratamos cuando navegas, creas una cuenta o compras en El Diván, para qué los usamos, con quién los compartimos y cómo puedes ejercer tus derechos."
      sections={[
        {
          title: "Responsable",
          content: (
            <>
              <p>
                El responsable del tratamiento de tus datos es {legal.name ? <strong>{legal.name}</strong> : "quien opera la tienda"}, bajo el nombre comercial El Diván · Mundo Psicoanalítico
                {legal.rfc ? <>, RFC {legal.rfc}</> : null}{legal.address ? <>, con domicilio en {legal.address}</> : null}.
              </p>
              <p>Para cualquier asunto relacionado con tus datos personales, {write}.</p>
            </>
          ),
        },
        {
          title: "Datos que tratamos",
          bullets: [
            "Cuenta: nombre, correo electrónico y contraseña (guardada cifrada, nunca en texto legible), historial de pedidos y cupones del programa de lealtad.",
            "Compra y envío: nombre, correo, teléfono, dirección de entrega, libros, importes, estado del pago y del envío, y número de guía.",
            "Pago: lo procesa Mercado Pago. No recibimos ni guardamos los datos completos de tu tarjeta; solo el identificador y el estado del pago.",
            "Facturación, si la pides: RFC, nombre o razón social, régimen fiscal, código postal, uso del CFDI y correo.",
            "Comunicación: mensajes que nos envías por el formulario de contacto o WhatsApp, avisos de reposición que solicitas, suscripción al boletín, y reseñas, comentarios y votos de utilidad que haces.",
            "Carrito: si escribes tu correo para pagar y no terminas la compra, guardamos ese carrito para poder recordártelo.",
            "Datos técnicos: cookies de sesión, el carrito guardado en tu navegador y, de forma temporal, la dirección IP para prevenir abusos (por ejemplo, demasiados intentos de inicio de sesión).",
          ],
        },
        {
          title: "Finalidades necesarias",
          paragraphs: ["Usamos tus datos para lo que nos pides y para cumplir la ley: crear y administrar tu cuenta; procesar pedidos y pagos; cotizar, generar y rastrear envíos; emitir facturas; atender dudas, aclaraciones, cambios y devoluciones; avisarte cuando vuelva un libro que pediste; aplicar el programa de lealtad; y mantener la seguridad de la tienda."],
        },
        {
          title: "Finalidades adicionales",
          content: (
            <>
              <p>Estas no son necesarias para tu compra y puedes negarte en cualquier momento sin que eso afecte tus pedidos:</p>
              <ul className="grid list-disc gap-1.5 pl-5">
                <li><strong>Boletín:</strong> novedades y promociones, solo si te suscribes y confirmas desde el correo que te enviamos. Cada envío trae un enlace para darte de baja.</li>
                <li><strong>Recordatorio de carrito:</strong> un correo si dejaste una compra sin terminar. Puedes pedir que no te lo enviemos.</li>
                <li><strong>Reseñas y comentarios:</strong> si escribes uno, lo publicamos con tu nombre y la inicial de tu apellido, nunca con tu correo.</li>
              </ul>
              <p>Para oponerte a cualquiera de ellas, {write}.</p>
            </>
          ),
        },
        {
          title: "Con quién compartimos tus datos",
          content: (
            <>
              <p>No vendemos ni rentamos tus datos. Solo compartimos lo indispensable con los proveedores que nos ayudan a operar la tienda, que los usan únicamente para prestarnos su servicio:</p>
              <ul className="grid list-disc gap-1.5 pl-5">
                <li>Mercado Pago, para procesar el pago.</li>
                <li>Skydropx y la paquetería que elijas, para entregar tu pedido (nombre, teléfono y dirección).</li>
                <li>Facturapi, para emitir tu factura ante el SAT, a quien la ley nos obliga a reportarla.</li>
                <li>Resend, para enviarte los correos de tu pedido, tu cuenta y, si lo autorizas, el boletín.</li>
                <li>Vercel y Neon, que alojan la tienda y su base de datos.</li>
              </ul>
              <p>Algunos de estos proveedores guardan información fuera de México. También podemos entregar datos a autoridades cuando una ley o una orden lo exija. Las compras hechas en nuestra tienda de Mercado Libre se rigen por el aviso de privacidad de Mercado Libre.</p>
            </>
          ),
        },
        {
          title: "Conservación y seguridad",
          paragraphs: [
            "Conservamos tus datos mientras tengas una cuenta o lo necesitemos para la finalidad que motivó su obtención. Los datos de pedidos y facturas se guardan durante el plazo que exigen las leyes fiscales.",
            "Protegemos la información con conexiones cifradas (HTTPS), contraseñas cifradas, acceso restringido al panel de administración y proveedores con medidas de seguridad reconocidas. Ningún sistema en internet es infalible; si ocurriera una vulneración que te afecte, te lo informaremos.",
          ],
        },
        {
          title: "Tus derechos ARCO",
          content: (
            <>
              <p>Puedes pedir acceso a tus datos, corregirlos, cancelarlos u oponerte a su uso (derechos ARCO), así como revocar tu consentimiento o limitar su uso. Para hacerlo, {write} con:</p>
              <ul className="grid list-disc gap-1.5 pl-5">
                <li>tu nombre y el correo con el que compraste o te registraste;</li>
                <li>el derecho que quieres ejercer y los datos a los que se refiere;</li>
                <li>una identificación oficial, o la de tu representante y el documento que lo acredite.</li>
              </ul>
              <p>Te responderemos en los plazos que marca la legislación de protección de datos personales. Si no estás de acuerdo con la respuesta, puedes acudir a la autoridad competente en la materia.</p>
            </>
          ),
        },
        {
          title: "Cookies",
          content: <p>Usamos solo cookies y almacenamiento necesarios para la sesión y el carrito; no usamos cookies de publicidad. Los detalles están en la <Link className={link} href="/politica-de-cookies">política de cookies</Link>.</p>,
        },
        {
          title: "Cambios a este aviso",
          paragraphs: ["Publicaremos cualquier cambio en esta página con su fecha de actualización. Si un cambio requiere tu consentimiento, te lo pediremos antes de aplicarlo."],
        },
      ]}
    />
  );
}
