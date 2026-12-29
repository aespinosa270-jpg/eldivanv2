// Página a la que se regresa después de iniciar sesión o crear la cuenta.
// Solo fichas de libro del propio sitio (evita redirecciones abiertas).
export function readReturnPath(value: unknown): string | undefined {
  return typeof value === "string" && /^\/libro\/[\w-]{1,200}$/.test(value) ? value : undefined;
}

export function accountHref(back: string | undefined, params: Record<string, string> = {}) {
  const query = new URLSearchParams({ ...params, ...(back ? { volver: back } : {}) }).toString();
  return query ? `/cuenta?${query}` : "/cuenta";
}
