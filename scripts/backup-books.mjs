// scripts/backup-books.mjs — respaldo de solo lectura de la tabla de libros de Postgres.
// Uso: node --env-file=.env.production.local scripts/backup-books.mjs
// Escribe data/respaldos/eldivan_books-<fecha>.json (ignorado por git). No imprime la DATABASE_URL.
import fs from "node:fs/promises";
import { neon } from "@neondatabase/serverless";

if (!process.env.DATABASE_URL) throw new Error("Falta DATABASE_URL en el entorno.");
const sql = neon(process.env.DATABASE_URL);
const tables = await sql.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name LIKE 'eldivan_%' ORDER BY 1");
const books = tables.some((t) => t.table_name === "eldivan_books")
  ? await sql.query("SELECT id, seq, slug, ml_item_id, payload, version FROM eldivan_books ORDER BY seq")
  : [];
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const file = `data/respaldos/eldivan_books-${stamp}.json`;
await fs.mkdir("data/respaldos", { recursive: true });
await fs.writeFile(file, JSON.stringify({ takenAt: new Date().toISOString(), tables: tables.map((t) => t.table_name), books }, null, 1));
console.log(`Tablas: ${tables.map((t) => t.table_name).join(", ") || "(ninguna)"}`);
console.log(`Libros respaldados: ${books.length} → ${file}`);
