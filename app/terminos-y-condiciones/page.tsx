import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/legal-page";
import { contactInfo, legalInfo } from "@/lib/store-info";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Términos y condiciones",
  description: "Condiciones para comprar en El Diván: precios, pagos, envíos, facturación, cancelaciones, devoluciones y reseñas.",
  alternates: { canonical: "/terminos-y-condiciones" },
};

const link = "text-accent underline";

export default function TermsPage() {
  const legal = legalInfo(); const contact = contactInfo();
  const reach = (
    <>
      {contact.email ? <>escríbenos a <a className={link} href={`mailto:${contact.email}`}>{contact.email}</a>, </> : null}
      {contact.whatsappUrl ? <>por WhatsApp al <a className={link} href={contact.whatsappUrl} target="_blank" rel="noopener noreferrer">{contact.phone}</a>, </> : null}
      usa el <Link className={link} href="/contacto">formulario de contacto</Link> o responde a cualquier correo de tu pedido
    </>
  );
  return (
    <LegalPage
      title="Términos y condiciones"
      intro="Estas condiciones aplican a las compras hechas en eldivan-mundopsicoanalitico.com.mx. Al hacer un pedido aceptas lo que se describe aquí."
      sections={[
        {
          title: "Quién vende",
          content: (
            <p>
              La tienda El Diván · Mundo Psicoanalítico es operada por {legal.name ? <strong>{legal.name}</strong> : "su titular"}
              {legal.rfc ? <>, RFC {legal.rfc}</> : null}{legal.address ? <>, con domicilio en {legal.address}</> : null}. Para cualquier duda o aclaración, {reach}.
            </p>
          ),
        },
        {
          title: "Productos y precios",
          paragraphs: [
            "Vendemos libros nuevos, salvo que la ficha indique otra cosa. Los precios están en pesos mexicanos e incluyen los impuestos que correspondan; el costo de envío se muestra aparte antes de pagar.",
            "Las existencias se actualizan constantemente, pero un libro puede agotarse mientras compras. Si después de pagar no podemos surtirlo, te avisamos y te devolvemos el importe completo de ese libro. Si hubiera un error evidente en un precio, te contactaremos antes de enviar y podrás cancelar con reembolso total.",
            "Las portadas son ilustrativas: la edición o reimpresión que recibes puede tener una portada distinta.",
          ],
        },
        {
          title: "Pedidos y pagos",
          paragraphs: [
            "Los pagos se hacen en Mercado Pago, con tarjeta u otros medios que ofrezca en ese momento. El total que pagas lo calcula la tienda con los precios vigentes, los cupones válidos y el envío cotizado.",
            "Reservamos tus libros durante 24 horas mientras completas el pago. Si el pago no se acredita en ese plazo, el pedido se cancela y los libros vuelven al catálogo. El pedido se confirma cuando Mercado Pago nos avisa que el pago fue aprobado; te enviamos un correo cuando se confirma el pago y otro cuando sale tu pedido.",
          ],
        },
        {
          title: "Envíos",
          paragraphs: [
            "Enviamos a todo México por paquetería. El costo y el tiempo estimado se cotizan con tu código postal antes de pagar. Cuando la tienda anuncia envío gratis a partir de cierto monto, se aplica automáticamente al alcanzarlo.",
            "Te enviamos el número de guía cuando sale tu pedido. Los tiempos de entrega son estimaciones de la paquetería y pueden variar por cobertura, días inhábiles o causas ajenas a la tienda. Revisa que tu dirección y teléfono sean correctos: un dato equivocado puede retrasar o impedir la entrega.",
          ],
        },
        {
          title: "Facturación",
          content: <p>Si necesitas factura (CFDI 4.0), pídela en el último paso de la compra con tus datos fiscales tal como aparecen en tu constancia. La emitimos después de confirmar el pago y la recibes por correo en PDF y XML. Si no la pides, la venta se factura a público en general, como marcan las reglas del SAT. Más detalles en <Link className={link} href="/ayuda#facturacion">Ayuda</Link>.</p>,
        },
        {
          title: "Cancelaciones",
          paragraphs: ["Puedes cancelar tu pedido sin costo mientras no se haya enviado. Te devolvemos el total por el mismo medio de pago, a través de Mercado Pago; el tiempo en que se refleja depende de tu banco o del medio que usaste."],
        },
        {
          title: "Cambios y devoluciones",
          content: (
            <>
              <p>Si tu libro llega dañado, con un defecto de impresión o encuadernación, o no es el que pediste, avísanos dentro de los 5 días hábiles siguientes a la entrega con tu número de pedido y fotos. Te enviamos el ejemplar correcto o te devolvemos su importe, y nosotros cubrimos el envío.</p>
              <p>Esto no limita los derechos que te da la Ley Federal de Protección al Consumidor. Si no logramos resolver una reclamación, puedes acudir a la Procuraduría Federal del Consumidor (Profeco).</p>
            </>
          ),
        },
        {
          title: "Cuenta, cupones y lealtad",
          paragraphs: [
            "Tu cuenta es personal: cuida tu contraseña. Puedes comprar sin cuenta, pero con ella ves tus pedidos y acumulas el programa de lealtad.",
            "Los cupones tienen las condiciones, vigencia y límites que se indiquen al otorgarlos; no son canjeables por efectivo y no se acumulan entre sí salvo que se diga lo contrario. Si cancelas un pedido, el cupón de lealtad que usaste vuelve a quedar disponible.",
          ],
        },
        {
          title: "Reseñas y comentarios",
          paragraphs: ["Para calificar, reseñar o comentar necesitas una cuenta. Las reseñas con la etiqueta «Compra verificada» son de personas que compraron y recibieron el libro en la tienda; las demás son de personas con cuenta cuya compra no hemos comprobado. Revisamos cada reseña y cada comentario antes de publicarlos y no publicamos los que contengan insultos, datos personales, publicidad o contenido ajeno al libro. Al enviarlos nos autorizas a mostrarlos en la ficha con tu nombre y la inicial de tu apellido."],
        },
        {
          title: "Uso del sitio",
          paragraphs: [
            "Las descripciones de los libros son informativas y no sustituyen la atención clínica, médica ni profesional. Los textos, el diseño y la marca de la tienda son de El Diván; las portadas, títulos y marcas de los libros pertenecen a sus editoriales y autores.",
            "Podemos actualizar estas condiciones; los cambios no afectan los pedidos ya pagados. Estas condiciones se rigen por las leyes de México.",
          ],
        },
      ]}
    />
  );
}
