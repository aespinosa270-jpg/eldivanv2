// scripts/set-stock.mjs
// Cambia existencias o «Bajo pedido» de libros concretos, sin entrar al panel uno por uno.
//
// Elegir libros (se pueden combinar):
//   --slug=slug-uno,slug-dos
//   --ml=MLM123,MLM456            (ID de Mercado Libre de la importación: mlProductId)
//   --archivo=lista.csv           (una fila por libro: «slug o MLM…,valor»; valor = número o «bajo pedido»)
//
// Qué hacer (para --slug/--ml; en --archivo lo dice cada fila):
//   --stock=N              existencias reales N y deja de ser «Bajo pedido» → «Disponible» (o «Agotado» si N = 0)
//   --bajo-pedido          vuelve a «Bajo pedido» (las existencias que tenga se conservan, pero no se usan)
//
// Siempre:
//   --dry-run              muestra lo que cambiaría y no escribe
//   --destino=local|db     por omisión: db si hay DATABASE_URL, si no data/admin-store.json
//
// Ejemplos:
//   node scripts/set-stock.mjs --slug=la-diferencia-autistica --stock=3 --dry-run
//   node scripts/set-stock.mjs --archivo=existencias.csv
//
// Nota: esto no registra un movimiento de inventario (entrada/salida). Para recibir mercancía con
// historial usa la app de inventario del panel; esto es para la carga inicial y correcciones.
import fs from "node:fs/promises";

const STORE = "data/admin-store.json";
const args = process.argv.slice(2);
const opt = (name) => (args.find((a) => a.startsWith(`--${name}=`)) || "").slice(name.length + 3);
const dryRun = args.includes("--dry-run");
const destino = opt("destino") || (process.env.DATABASE_URL ? "db" : "local");
if (!["local", "db"].includes(destino)) throw new Error(`--destino debe ser local o db (recibí «${destino}»).`);
if (destino === "db" && !process.env.DATABASE_URL) throw new Error("--destino=db necesita DATABASE_URL en el entorno.");

// ── qué cambiar ──
/** @type {{ key: string, value: number | "bajo pedido" }[]} */
const wanted = [];
const parseValue = (raw, where) => {
  const v = String(raw ?? "").trim().toLowerCase();
  if (/^bajo[\s-]?pedido$/.test(v)) return "bajo pedido";
  const n = Number(v);
  if (v !== "" && Number.isInteger(n) && n >= 0 && n < 100000) return n;
  throw new Error(`${where}: «${raw}» no es un número entero (0 o más) ni «bajo pedido».`);
};
const single = args.includes("--bajo-pedido") ? "bajo pedido" : opt("stock") !== "" ? parseValue(opt("stock"), "--stock") : null;
for (const key of [...opt("slug").split(","), ...opt("ml").split(",")].map((s) => s.trim()).filter(Boolean)) {
  if (single === null) throw new Error("Indica --stock=N o --bajo-pedido para los libros de --slug/--ml.");
  wanted.push({ key, value: single });
}
if (opt("archivo")) {
  const lines = (await fs.readFile(opt("archivo"), "utf8")).replace(/^﻿/, "").split(/\r?\n/);
  lines.forEach((line, i) => {
    if (!line.trim() || /^\s*(slug|libro|id)\s*[,;]/i.test(line)) return; // vacía o encabezado
    const [key, value] = line.split(/[,;\t]/);
    wanted.push({ key: key.trim(), value: parseValue(value, `${opt("archivo")}, línea ${i + 1}`) });
  });
}
if (!wanted.length) {
  console.log("Nada que hacer. Ejemplo: node scripts/set-stock.mjs --slug=mi-libro --stock=3 --dry-run");
  process.exit(1);
}

// ── leer ──
let books, raw, sql, versions;
if (destino === "local") {
  raw = JSON.parse(await fs.readFile(STORE, "utf8"));
  books = raw.books;
} else {
  const { neon } = await import("@neondatabase/serverless");
  sql = neon(process.env.DATABASE_URL);
  const rows = await sql.query("SELECT payload, version FROM eldivan_books");
  const parse = (p) => (typeof p === "string" ? JSON.parse(p) : p);
  books = rows.map((r) => parse(r.payload));
  versions = new Map(rows.map((r) => [parse(r.payload).id, Number(r.version)]));
}
const bySlug = new Map(books.map((b) => [b.slug, b]));
const byMl = new Map(books.flatMap((b) => [b.mlProductId, b.mlItemId].filter(Boolean).map((id) => [id.toUpperCase(), b])));

// ── plan ──
const state = (b) => (b.onDemand ? "Bajo pedido" : b.stock > 0 ? `${b.stock} pzas. (Disponible)` : "Agotado");
const changed = new Map();
const missing = [];
for (const { key, value } of wanted) {
  const book = bySlug.get(key) ?? byMl.get(key.toUpperCase());
  if (!book) { missing.push(key); continue; }
  const next = { ...(changed.get(book.id)?.after ?? book) };
  if (value === "bajo pedido") next.onDemand = true;
  else { next.stock = value; delete next.onDemand; }
  next.available = next.stock > 0;
  changed.set(book.id, { before: book, after: next });
}
const real = [...changed.values()].filter(({ before, after }) => JSON.stringify(before) !== JSON.stringify(after));

console.log(`${dryRun ? "SIMULACIÓN (--dry-run): no se escribe nada." : "CAMBIOS"}  Destino: ${destino === "local" ? STORE : "Postgres (DATABASE_URL)"}`);
for (const { before, after } of real) console.log(`  ${before.title.slice(0, 60).padEnd(60)}  ${state(before)}  →  ${state(after)}`);
console.log(`\n${real.length} libro(s) cambian · ${changed.size - real.length} ya estaban así · ${missing.length} no encontrados`);
if (missing.length) console.log(`  No encontrados (slug o MLM…): ${missing.join(", ")}`);
if (dryRun || !real.length) process.exit(missing.length ? 2 : 0);

// ── escribir ──
if (destino === "local") {
  await fs.copyFile(STORE, `${STORE}.antes-de-set-stock`);
  const byId = new Map(real.map(({ after }) => [after.id, after]));
  raw.books = raw.books.map((b) => byId.get(b.id) ?? b);
  await fs.writeFile(`${STORE}.tmp`, JSON.stringify(raw, null, 2), "utf8");
  await fs.rename(`${STORE}.tmp`, STORE);
  console.log(`Listo. Copia previa: ${STORE}.antes-de-set-stock`);
} else {
  // Misma concurrencia optimista que la tienda: si alguien cambió el libro mientras tanto, no se pisa.
  const results = await sql.transaction(real.map(({ after }) => sql.query("UPDATE eldivan_books SET payload = $2::jsonb, version = version + 1, updated_at = now() WHERE id = $1 AND version = $3 RETURNING id", [after.id, JSON.stringify(after), versions.get(after.id)])));
  const skipped = results.filter((rows) => !rows.length).length;
  console.log(`Listo: ${real.length - skipped} actualizados${skipped ? `, ${skipped} no (cambiaron mientras tanto; vuelve a correrlo)` : ""}.`);
}
