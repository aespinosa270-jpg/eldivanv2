// Validación del formulario de contacto, compartida por la página y la ruta.
export const CONTACT_TOPICS = ["Un pedido", "Facturación", "Disponibilidad de un libro", "Pedidos para instituciones o congresos", "Presentaciones, conferencias y colaboraciones", "Otro"] as const;
export const EVENTS_TOPIC: ContactTopic = "Presentaciones, conferencias y colaboraciones";
export type ContactTopic = (typeof CONTACT_TOPICS)[number];
export type ContactInput = { name: string; email: string; topic: ContactTopic; order?: string; message: string };

export function parseContact(body: Record<string, unknown>): { ok: true; value: ContactInput } | { ok: false; errors: Partial<Record<keyof ContactInput, string>> } {
  const text = (key: string, max: number) => (typeof body[key] === "string" ? (body[key] as string).trim().slice(0, max) : "");
  const value = { name: text("name", 100), email: text("email", 254).toLowerCase(), topic: text("topic", 60) as ContactTopic, order: text("order", 40), message: text("message", 4000) };
  const errors: Partial<Record<keyof ContactInput, string>> = {};
  if (value.name.length < 2) errors.name = "Escribe tu nombre.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email)) errors.email = "Escribe un correo válido para poder responderte.";
  if (!CONTACT_TOPICS.includes(value.topic)) errors.topic = "Elige un tema.";
  if (value.message.length < 10) errors.message = "Cuéntanos un poco más (al menos 10 caracteres).";
  if (value.order && !/^[A-Za-z0-9-]{3,40}$/.test(value.order)) errors.order = "El número de pedido solo lleva letras, números y guiones.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { ...value, order: value.order || undefined } };
}
