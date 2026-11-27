import { cfdiUses, taxSystems } from "@/lib/fiscal";

/**
 * Validación por campo para mostrar el error junto a cada control.
 * Replica las reglas de /api/checkout y lib/fiscal (el servidor sigue validando todo).
 */
export type AddressFields = { name: string; phone: string; street: string; neighborhood: string; city: string; state: string; postalCode: string; references: string };
export type FiscalFields = { rfc: string; legalName: string; taxSystem: string; postalCode: string; cfdiUse: string };
export type FieldErrors<T> = Partial<Record<keyof T, string>>;

export function normalizePhone(phone: string) {
  return phone.replace(/\D/g, "").replace(/^52(?=\d{10}$)/, "");
}

export function validateAddress(address: AddressFields, fallbackName: string): FieldErrors<AddressFields> {
  const errors: FieldErrors<AddressFields> = {};
  if ((address.name.trim() || fallbackName).length < 2) errors.name = "Escribe el nombre de quien recibe.";
  if (!/^\d{10}$/.test(normalizePhone(address.phone))) errors.phone = "Escribe un teléfono de 10 dígitos; la paquetería lo usa para contactarte.";
  if (address.street.trim().length < 3) errors.street = "Escribe la calle y el número.";
  if (address.neighborhood.trim().length < 2) errors.neighborhood = "Escribe la colonia.";
  if (!/^\d{5}$/.test(address.postalCode)) errors.postalCode = "El código postal tiene 5 dígitos.";
  if (address.city.trim().length < 2) errors.city = "Escribe la ciudad o municipio.";
  if (!address.state) errors.state = "Elige el estado.";
  return errors;
}

const RFC = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/;

export function validateFiscalFields(fiscal: FiscalFields): FieldErrors<FiscalFields> {
  const errors: FieldErrors<FiscalFields> = {};
  if (!RFC.test(fiscal.rfc.trim().toUpperCase())) errors.rfc = "Revisa el RFC: 12 caracteres para empresas o 13 para personas físicas.";
  if (fiscal.legalName.trim().length < 3) errors.legalName = "Escribe tu nombre o razón social como aparece en tu constancia fiscal.";
  if (!taxSystems[fiscal.taxSystem]) errors.taxSystem = "Elige tu régimen fiscal.";
  if (!/^\d{5}$/.test(fiscal.postalCode)) errors.postalCode = "El código postal fiscal tiene 5 dígitos.";
  if (!cfdiUses[fiscal.cfdiUse]) errors.cfdiUse = "Elige el uso del CFDI.";
  return errors;
}

export const hasErrors = (errors: object) => Object.keys(errors).length > 0;
