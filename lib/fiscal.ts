// Shared by the checkout form (client) and the server validation. Catalogs are SAT's CFDI 4.0 codes.
export const taxSystems: Record<string, string> = {
  "601": "General de Ley Personas Morales", "603": "Personas Morales con Fines no Lucrativos", "605": "Sueldos y Salarios",
  "606": "Arrendamiento", "607": "Enajenación o Adquisición de Bienes", "608": "Demás ingresos", "610": "Residentes en el Extranjero",
  "612": "Personas Físicas con Actividades Empresariales y Profesionales", "614": "Ingresos por intereses", "615": "Ingresos por premios",
  "616": "Sin obligaciones fiscales", "620": "Sociedades Cooperativas de Producción", "621": "Incorporación Fiscal",
  "622": "Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras", "623": "Opcional para Grupos de Sociedades", "624": "Coordinados",
  "625": "Actividades Empresariales con ingresos por Plataformas Tecnológicas", "626": "Régimen Simplificado de Confianza",
};
export const cfdiUses: Record<string, string> = {
  G01: "Adquisición de mercancías", G03: "Gastos en general", D01: "Honorarios médicos, dentales y hospitalarios",
  D10: "Pagos por servicios educativos (colegiaturas)", S01: "Sin efectos fiscales", CP01: "Pagos",
};
const RFC = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/;
export function validateFiscal(input: unknown): { ok: true; value: import("@/lib/admin-data").FiscalData } | { ok: false; error: string } {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const rfc = String(raw.rfc || "").trim().toUpperCase();
  const legalName = String(raw.legalName || "").trim().replace(/\s+/g, " ").toUpperCase().slice(0, 254);
  const taxSystem = String(raw.taxSystem || "").trim();
  const postalCode = String(raw.postalCode || "").trim();
  const cfdiUse = String(raw.cfdiUse || "").trim();
  if (!RFC.test(rfc)) return { ok: false, error: "El RFC no tiene un formato válido." };
  if (legalName.length < 3) return { ok: false, error: "Escribe tu nombre o razón social tal como aparece en tu constancia fiscal." };
  if (!taxSystems[taxSystem]) return { ok: false, error: "Selecciona tu régimen fiscal." };
  if (!/^\d{5}$/.test(postalCode)) return { ok: false, error: "El código postal fiscal debe tener 5 dígitos." };
  if (!cfdiUses[cfdiUse]) return { ok: false, error: "Selecciona el uso del CFDI." };
  return { ok: true, value: { rfc, legalName, taxSystem, postalCode, cfdiUse } };
}
