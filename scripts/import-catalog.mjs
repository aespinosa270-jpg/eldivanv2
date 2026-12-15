// scripts/import-catalog.mjs
// Importa data/catalogo-limpio.json (salida de prepare-catalog.mjs) al catálogo de la tienda.
//
// Uso:
//   node scripts/import-catalog.mjs --dry-run            ← solo muestra el plan; no escribe nada
//   node scripts/import-catalog.mjs                      ← importa
//   Opciones: --destino=local|db   (por omisión: db si hay DATABASE_URL, si no local)
//             --sin-categorias     (no asigna corriente/tema/etapa por palabras clave)
//             --plan=archivo.json  (guarda el plan completo, libro por libro)
//
// Destinos (los mismos que usa lib/admin-data.ts):
//   local → data/admin-store.json
//   db    → Postgres (tabla eldivan_books), con DATABASE_URL en el entorno.
//
// Idempotente: cada libro se identifica por su slug y por el ID de Mercado Libre (`mlProductId`).
// Repetir la importación no duplica nada ni pisa lo que la dueña ya corrigió en el panel: un libro
// que ya existe solo recibe los datos que todavía le faltan (portada, autor, editorial, año…);
// el título, el precio, las existencias y «bajo pedido» de un libro existente nunca se tocan.
// Los libros nuevos entran como «Bajo pedido» (onDemand), con stock 0.
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

const INPUT = "data/catalogo-limpio.json";
const STORE = "data/admin-store.json";
const MAX_SLUG = 60;

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const noCategories = args.includes("--sin-categorias");
const planFile = (args.find((a) => a.startsWith("--plan=")) || "").split("=")[1];
const destino = (args.find((a) => a.startsWith("--destino=")) || "").split("=")[1] || (process.env.DATABASE_URL ? "db" : "local");
if (!["local", "db"].includes(destino)) throw new Error(`--destino debe ser local o db (recibí «${destino}»).`);
if (destino === "db" && !process.env.DATABASE_URL) throw new Error("--destino=db necesita DATABASE_URL en el entorno.");

const taxonomy = await import(path.resolve("data/catalog-taxonomy.ts"));
const LIFE_STAGES = new Set(taxonomy.lifeStages.map((s) => s.name));
const TOPICS = new Set(taxonomy.clinicalTopics);
const ORIENTATIONS = new Set(taxonomy.theoreticalOrientations);

// ───────────────────────── utilidades ─────────────────────────

const fold = (s) =>
  String(s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
/** Igual que slugify de lib/admin-data.ts, sin el límite de 80. */
const slugify = (s) =>
  String(s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
const SLUG_STOP = new Set(["de", "del", "la", "las", "el", "los", "y", "e", "en", "a", "al", "con", "para", "por", "un", "una", "o", "u", "lo"]);

/** Slug corto: el título hasta ~60 caracteres, cortado entre palabras y sin palabras vacías al final. */
function shortSlug(title) {
  let parts = slugify(title).split("-").filter(Boolean);
  while (parts.join("-").length > MAX_SLUG && parts.length > 1) parts.pop();
  while (parts.length > 1 && SLUG_STOP.has(parts.at(-1))) parts.pop();
  return parts.join("-").slice(0, MAX_SLUG) || "libro";
}
const surnameSlug = (author) => {
  const first = String(author ?? "").split(/,| y /)[0].trim();
  return slugify(first.split(/\s+/).at(-1) ?? "");
};

// ───────────────────────── categorías por palabras clave ─────────────────────────
// Conservador: solo palabras inequívocas del título (y, para la corriente, autores muy identificados).
// Lo que no encaja se deja vacío; cada libro con categorías automáticas queda anotado para revisión.

const RULES = {
  theoreticalOrientations: [
    ["Lacan y orientación lacaniana", /\blacan|\blacanian|\bsinthome\b|\bgoce\b|\bel pase\b/, /\b(jacques alain miller|eric laurent|colette soler|massimo recalcati|slavoj zizek|alenka zupancic|mladen dolar|roberto harari|alfredo eidelsztein|jean claude maleval|herve castanet|silvia elena tendlarz|escuela de la orientacion lacaniana|escuela orientacion lacaniana)\b/],
    ["Freud y tradición freudiana", /\bfreud/, /\bsigmund freud\b/],
    ["Melanie Klein y postkleinianos", /\bklein|\bkleinian/, /\b(robert hinshelwood|john steiner)\b/],
    ["Bion y desarrollos bionianos", /\bbion\b|\bbionian/, null],
    ["Winnicott", /\bwinnicott/, /\bwinnicott\b/],
    ["Meltzer", /\bmeltzer\b/, /\bdonald meltzer\b/],
    ["Psicoanálisis vincular", /\bvincular\b|\bintersubjetiv/, /\b(rene kaes|adriana zadunaisky)\b/],
    ["Psicoanálisis francés", null, /\b(jean laplanche|andre green|piera aulagnier|didier anzieu|francoise dolto|maud mannoni|pierre fedida|pierre marty|joyce mcdougall|sylvie le poulichet|francoise davoine|eric smadja|monique david menard|paul laurent assoun|claude le guen|michel de m uzan|marilia aisenstein|philippe gutton|jean pierre lebrun|serge leclaire)\b/],
  ],
  clinicalTopics: [
    ["Autismo y psicosis infantil", /\bautis/],
    ["Psicosis", /\bpsicosis\b|\bpsicotic|\besquizofren|\bparanoi|\bdelirio/],
    ["Neurosis", /\bneurosis\b|\bhisteri|\bobsesi[oó]n|\bfobia/],
    ["Personalidad, narcisismo y estados límite", /\bnarcis|\bborderline\b|\bestados? limite|\bpaciente limite|\bperversi|\bpsicopatia\b/],
    ["Trauma", /\btrauma|\babuso sexual|\bviolencias? sexual|\bincesto|\bresiliencia/],
    ["Adicciones y toxicomanías", /\badicci|\btoxicoman|\bdrogas?\b|\balcohol|\bconsumo problematico|\bel toxico\b/],
    ["Trastornos de la alimentación", /\banorex|\bbulimi|\balimentari|\bobesidad/],
    ["Cuerpo y psicosomática", /\bpsicosomat|\bcuerpos?\b/],
    ["Sexualidad y género", /\bsexual|\bsexuacion|\bgenero\b|\bfeminis|\bfemenin|\bmasculin|\btransgenero|\btransexual|\bqueer\b|\bhomosexual|\berotis/],
    ["Duelo y pérdida", /\bduelo|\bperdidas?\b|\bmelancol/],
    ["Suicidio y autolesiones", /\bsuicid|\bautolesi/],
    ["TDAH y problemáticas escolares", /\btdah\b|\badd\b|\bhiperactiv|\bdesatent|\bproblematicas escolares|\baprendizaje\b/],
    ["Pareja y familia", /\bpareja|\bfamilia|\bparentalidad|\bmaternidad|\bpaternidad|\bfratern/],
  ],
  lifeStages: [
    ["Prenatal y perinatal", /\bprenatal|\bperinatal|\bembarazo|\bparto\b|\bfetal|\bfeto\b|\binfertilidad|\breproduccion asistida/],
    ["Bebés y primera infancia", /\bbebes?\b|\bprimera infancia|\blactancia|\brecien nacido|\bprematuro/],
    ["Infancia", /\binfanc|\binfantil|\bninos?\b|\bninas?\b|\bninez\b|\bcon ninos\b/],
    ["Adolescencia", /\badolescen|\bpuber|\bjuventud/],
    ["Clínica con adultos", /\badultos?\b/],
    ["Pareja y familia", /\bpareja|\bfamilia/],
    ["Envejecimiento y vejez", /\bvejez|\benvejec|\badultos? mayores?|\bancian/],
  ],
};
// "La función de la escuela", "el niño" en títulos sobre Lacan, etc. son temas, no categorías del lector: se aceptan.

function categorize(book) {
  const text = fold(`${book.title} ${book.originalTitle}`);
  const author = fold(book.author ?? "");
  const out = { lifeStages: [], clinicalTopics: [], theoreticalOrientations: [] };
  for (const [field, rules] of Object.entries(RULES)) {
    for (const [name, titleRe, authorRe] of rules) {
      if ((titleRe && titleRe.test(text)) || (authorRe && authorRe.test(author))) out[field].push(name);
    }
  }
  // Validación contra la taxonomía real de la tienda.
  out.lifeStages = out.lifeStages.filter((n) => LIFE_STAGES.has(n));
  out.clinicalTopics = out.clinicalTopics.filter((n) => TOPICS.has(n));
  out.theoreticalOrientations = out.theoreticalOrientations.filter((n) => ORIENTATIONS.has(n));
  return out;
}

// ───────────────────────── datos que venían en el título original ─────────────────────────

function yearFrom(original) {
  const m = original.match(/\((19|20)(\d\d)\)\s*$/) || original.match(/,\s*(19|20)(\d\d)\s*$/);
  const y = m ? Number(m[1] + m[2]) : 0;
  return y >= 1900 && y <= new Date().getFullYear() + 1 ? y : 0;
}
function languageFrom(original) {
  if (/\ben\s+espa[nñ]ol\b/i.test(original)) return "Español";
  if (/\ben\s+ingl[eé]s\b|\(ingl[eé]s\)|versi[oó]n en ingl[eé]s/i.test(original)) return "Inglés";
  return undefined;
}

// ───────────────────────── almacenamiento ─────────────────────────

async function loadStore() {
  if (destino === "local") {
    const store = JSON.parse(await fs.readFile(STORE, "utf8"));
    return { books: store.books, raw: store };
  }
  const { neon } = await import("@neondatabase/serverless");
  const sql = neon(process.env.DATABASE_URL);
  const rows = await sql.query("SELECT payload, version FROM eldivan_books ORDER BY seq DESC");
  return { books: rows.map((r) => (typeof r.payload === "string" ? JSON.parse(r.payload) : r.payload)), versions: new Map(rows.map((r) => [((typeof r.payload === "string" ? JSON.parse(r.payload) : r.payload)).id, Number(r.version)])), sql };
}

async function saveStore(ctx, plan) {
  const creates = plan.filter((p) => p.action === "crear").map((p) => p.book);
  const updates = plan.filter((p) => p.action === "completar").map((p) => p.book);
  if (destino === "local") {
    const byId = new Map(updates.map((b) => [b.id, b]));
    ctx.raw.books = [...creates, ...ctx.raw.books.map((b) => byId.get(b.id) ?? b)];
    const tmp = `${STORE}.tmp`;
    await fs.copyFile(STORE, `${STORE}.antes-de-importar`);
    await fs.writeFile(tmp, JSON.stringify(ctx.raw, null, 2), "utf8");
    await fs.rename(tmp, STORE);
    return;
  }
  // Postgres: tandas de 100 en transacción; las actualizaciones exigen la misma versión que se leyó.
  const { sql } = ctx;
  const statements = [
    // Se insertan del último al primero: la tienda lista por seq descendente, así quedan en el orden del archivo.
    ...[...creates].reverse().map((b) => sql.query("INSERT INTO eldivan_books (id, slug, ml_item_id, payload) VALUES ($1, $2, $3, $4::jsonb) ON CONFLICT DO NOTHING", [b.id, b.slug, b.mlItemId || null, JSON.stringify(b)])),
    ...updates.map((b) => sql.query("UPDATE eldivan_books SET payload = $2::jsonb, version = version + 1, updated_at = now() WHERE id = $1 AND version = $3", [b.id, JSON.stringify(b), ctx.versions.get(b.id)])),
  ];
  for (let i = 0; i < statements.length; i += 100) await sql.transaction(statements.slice(i, i + 100));
}

// ───────────────────────── plan ─────────────────────────

const incoming = JSON.parse(await fs.readFile(INPUT, "utf8"));
const ctx = await loadStore();
const existing = ctx.books;
const now = new Date().toISOString();

const byMl = new Map(existing.filter((b) => b.mlProductId).map((b) => [b.mlProductId, b]));
const bySlug = new Map(existing.map((b) => [b.slug, b]));
const sameBook = (old, b) => old.mlProductId === b.mlId || (!old.mlProductId && fold(old.title) === fold(b.title) && fold(old.author) === fold(b.author ?? ""));

const taken = new Set(existing.map((b) => b.slug));
const plan = [];
const slugCollisions = [];

for (const b of incoming) {
  // 1) ¿Ya está? Por ID de Mercado Libre; si no, por slug propuesto (solo si es el mismo libro).
  const proposed = shortSlug(b.title);
  let match = byMl.get(b.mlId);
  if (!match && bySlug.has(proposed) && sameBook(bySlug.get(proposed), b)) match = bySlug.get(proposed);

  const notes = [...(b.needsReview ?? [])];
  const truncated = notes.some((n) => /cortado/.test(n));
  if (truncated) notes.push("COMPLETAR: el título parece cortado por Mercado Libre");
  const cats = noCategories ? { lifeStages: [], clinicalTopics: [], theoreticalOrientations: [] } : categorize(b);
  if (cats.lifeStages.length + cats.clinicalTopics.length + cats.theoreticalOrientations.length) notes.push("categorías asignadas por palabras clave del título: confirmar");
  const year = yearFrom(b.originalTitle);
  const language = languageFrom(b.originalTitle);
  const cover = b.image ? { coverImage: b.image, coverSource: b.sourceImage } : {};

  if (match) {
    // Completa solo lo que falta. No toca título, slug, precio ni existencias.
    const book = { ...match };
    const filled = [];
    const fill = (key, value) => {
      if (value === undefined || value === null || value === "" || value === 0) return;
      const empty = book[key] === undefined || book[key] === null || book[key] === "" || book[key] === 0;
      if (empty) (book[key] = value), filled.push(key);
    };
    fill("mlProductId", b.mlId);
    fill("author", b.author);
    fill("publisher", b.editorial);
    fill("year", year);
    fill("language", language);
    fill("coverImage", cover.coverImage);
    fill("coverSource", cover.coverSource);
    if (!book.lifeStages?.length && !book.clinicalTopics?.length && !book.theoreticalOrientations?.length && (cats.lifeStages.length + cats.clinicalTopics.length + cats.theoreticalOrientations.length)) {
      Object.assign(book, cats);
      filled.push("categorías");
    }
    plan.push({ action: filled.length ? "completar" : "sin cambios", mlId: b.mlId, slug: book.slug, filled, book, source: b });
    continue;
  }

  // 2) Nuevo: slug corto y único.
  let slug = proposed;
  if (taken.has(slug)) {
    const other = bySlug.get(slug);
    slugCollisions.push({ slug, title: b.title, with: other ? `libro ya existente «${other.title}»` : "otro libro de esta importación" });
    const sur = surnameSlug(b.author);
    if (sur && !taken.has(`${slug}-${sur}`) && `${slug}-${sur}`.length <= MAX_SLUG + 15) slug = `${slug}-${sur}`;
    for (let n = 2; taken.has(slug); n++) slug = `${proposed}-${n}`;
  }
  taken.add(slug);

  const book = {
    id: randomUUID(),
    slug,
    title: b.title,
    author: b.author ?? "",
    publisher: b.editorial ?? "",
    description: "",
    price: b.price,
    year,
    ...(language ? { language } : {}),
    // «Bajo pedido»: se puede comprar sin existencias (ver Book.onDemand). Para pasar a stock real: scripts/set-stock.mjs.
    available: false,
    stock: 0,
    onDemand: true,
    isNew: false,
    createdAt: now,
    mlProductId: b.mlId,
    ...cover,
    ...cats,
    ...(notes.length ? { importNotes: notes } : {}),
  };
  plan.push({ action: "crear", mlId: b.mlId, slug, book, source: b, truncated });
}

// ───────────────────────── resumen ─────────────────────────

const count = (pred) => plan.filter(pred).length;
const created = plan.filter((p) => p.action === "crear");
const pct = (n) => `${n} (${Math.round((100 * n) / Math.max(1, created.length))}%)`;
const tally = (field) => {
  const m = new Map();
  for (const p of created) for (const v of p.book[field]) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};

console.log(`\n${dryRun ? "SIMULACIÓN (--dry-run): no se escribió nada." : "IMPORTACIÓN"}  Destino: ${destino === "local" ? STORE : "Postgres (DATABASE_URL)"}`);
console.log(`Libros en el archivo: ${incoming.length} · ya en la tienda antes: ${existing.length}\n`);
console.log(`  Crear:        ${count((p) => p.action === "crear")}`);
console.log(`  Completar:    ${count((p) => p.action === "completar")}   (ya existían; solo se llenan datos vacíos)`);
console.log(`  Sin cambios:  ${count((p) => p.action === "sin cambios")}`);
console.log(`  Descartados:  0`);

console.log(`\nCampos vacíos en los libros nuevos:`);
console.log(`  autor:        ${pct(created.filter((p) => !p.book.author).length)}`);
console.log(`  editorial:    ${pct(created.filter((p) => !p.book.publisher).length)}`);
console.log(`  descripción:  ${pct(created.filter((p) => !p.book.description).length)}`);
console.log(`  año:          ${pct(created.filter((p) => !p.book.year).length)}   (el año solo se toma si venía en el título original)`);
console.log(`  idioma:       ${pct(created.filter((p) => !p.book.language).length)}`);
console.log(`  ISBN/páginas: ${pct(created.length)}   (el archivo de Mercado Libre no los trae)`);
console.log(`  portada:      ${pct(created.filter((p) => !p.book.coverImage).length)}`);
console.log(`  existencias:  ${created.filter((p) => p.book.onDemand).length} entran como «Bajo pedido» (stock 0, se pueden comprar); cambiar con scripts/set-stock.mjs`);

console.log(`\nMarcados para revisar (importNotes): ${pct(created.filter((p) => p.book.importNotes).length)}`);
console.log(`  de ellos, título posiblemente cortado (COMPLETAR): ${created.filter((p) => p.truncated).length}`);

const noCat = created.filter((p) => !p.book.lifeStages.length && !p.book.clinicalTopics.length && !p.book.theoreticalOrientations.length).length;
for (const [field, label] of [["theoreticalOrientations", "Corriente"], ["clinicalTopics", "Tema clínico"], ["lifeStages", "Etapa de vida"]]) {
  const t = tally(field);
  const none = created.filter((p) => !p.book[field].length).length;
  console.log(`\n${label}: con alguna ${pct(created.length - none)} · vacía ${pct(none)}`);
  for (const [name, n] of t) console.log(`  ${String(n).padStart(4)}  ${name}`);
}
console.log(`\nSin ninguna categoría: ${pct(noCat)}`);

const lens = created.map((p) => p.slug.length);
const oldLens = created.map((p) => p.source.slug.length);
console.log(`\nSlugs: nuevos de ${Math.min(...lens)}–${Math.max(...lens)} caracteres (promedio ${Math.round(lens.reduce((a, b) => a + b, 0) / Math.max(1, lens.length))}); los de Mercado Libre medían hasta ${Math.max(...oldLens)}.`);
console.log(`  Repetidos resueltos: ${slugCollisions.length}`);
for (const c of slugCollisions.slice(0, 8)) console.log(`   · «${c.title}» chocaba con ${c.with} (${c.slug})`);
console.log(`  Ejemplos:`);
for (const p of created.slice(0, 5)) console.log(`   /libro/${p.slug}\n      antes: ${p.source.slug}`);
console.log(`  Portadas: /libros/<ID de Mercado Libre>.webp (no dependen del slug).`);

if (planFile) {
  await fs.writeFile(planFile, JSON.stringify(plan.map(({ action, mlId, slug, filled, book }) => ({ action, mlId, slug, filled, book })), null, 2));
  console.log(`\nPlan completo: ${planFile}`);
}

if (!dryRun) {
  await saveStore(ctx, plan);
  console.log(`\nListo.${destino === "local" ? ` Copia del almacén anterior: ${STORE}.antes-de-importar` : ""}`);
}
