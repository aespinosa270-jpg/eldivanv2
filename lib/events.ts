import "server-only";
import { neon } from "@neondatabase/serverless";

/**
 * Bitácora de integraciones (pagos, correos, facturas, envíos, Mercado Libre).
 *
 * Vive en su propia tabla de solo inserción para no competir con las escrituras de la tienda,
 * y se consulta desde Administración → Diagnóstico. Nunca guarda secretos: quien registra un
 * evento solo pasa mensajes legibles e identificadores (pedido, pago), jamás claves ni tokens.
 * Registrar nunca lanza errores: la bitácora no debe tumbar un cobro ni un webhook.
 */
export type EventSource = "pagos" | "correo" | "facturas" | "envios" | "mercadolibre" | "inventario" | "catalogo" | "cron";
export type EventLevel = "info" | "warn" | "error";
export type IntegrationEvent = { id: string; at: string; source: EventSource; level: EventLevel; message: string; ref?: string };

const MAX_MEMORY = 200;
const memory: IntegrationEvent[] = [];
let schemaReady: Promise<void> | null = null;

const sql = () => neon(process.env.DATABASE_URL!);
function ensureSchema() {
  schemaReady ||= (async () => {
    await sql()`CREATE TABLE IF NOT EXISTS eldivan_events (id bigserial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), source text NOT NULL, level text NOT NULL, message text NOT NULL, ref text)`;
  })().catch((error) => { schemaReady = null; throw error; });
  return schemaReady;
}

export async function logEvent(source: EventSource, level: EventLevel, message: string, ref?: string) {
  const text = message.slice(0, 1000);
  const line = `[${source}] ${ref ? `${ref} · ` : ""}${text}`;
  if (level === "error") console.error(line); else if (level === "warn") console.warn(line); else console.info(line);
  try {
    if (process.env.DATABASE_URL) {
      await ensureSchema();
      await sql()`INSERT INTO eldivan_events (source, level, message, ref) VALUES (${source}, ${level}, ${text}, ${ref ?? null})`;
      return;
    }
    memory.unshift({ id: String(Date.now()) + Math.random().toString(36).slice(2, 6), at: new Date().toISOString(), source, level, message: text, ...(ref ? { ref } : {}) });
    memory.length = Math.min(memory.length, MAX_MEMORY);
  } catch (error) {
    console.error("[bitacora] no se pudo registrar el evento:", error);
  }
}

export async function recentEvents(limit = 100): Promise<IntegrationEvent[]> {
  if (!process.env.DATABASE_URL) return memory.slice(0, limit);
  await ensureSchema();
  const rows = await sql()`SELECT id, at, source, level, message, ref FROM eldivan_events ORDER BY id DESC LIMIT ${limit}`;
  return rows.map((row) => ({ id: String(row.id), at: new Date(row.at as string).toISOString(), source: row.source as EventSource, level: row.level as EventLevel, message: String(row.message), ...(row.ref ? { ref: String(row.ref) } : {}) }));
}

export async function purgeOldEvents(days = 60) {
  if (!process.env.DATABASE_URL) return;
  await ensureSchema();
  await sql()`DELETE FROM eldivan_events WHERE at < now() - make_interval(days => ${days})`;
}
