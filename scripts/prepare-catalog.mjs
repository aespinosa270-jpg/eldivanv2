// scripts/prepare-catalog.mjs
// Limpia el catálogo exportado de Mercado Libre y descarga las portadas.
//
// Uso: node scripts/prepare-catalog.mjs [--limit=10] [--no-images]
//
// Entrada:  data/eldivan-catalogo-v2.json
// Salidas:  data/catalogo-limpio.json      (todos los libros, con `needsReview`)
//           data/revision-titulos.txt      (los que hay que revisar a mano)
//           public/libros/<mlId>.webp      (portadas)
//
// Reglas: solo se reordena, se corrige mayúsculas o se quita texto que ya venía
// en el título o el autor originales. Nunca se inventa un dato: si algo no se
// puede resolver con seguridad, se deja como está y se manda a revisión.
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const INPUT = "data/eldivan-catalogo-v2.json";
const OUTPUT = "data/catalogo-limpio.json";
const REVIEW = "data/revision-titulos.txt";
const IMG_DIR = "public/libros";
const CONCURRENCY = 8;

// ───────────────────────── utilidades ─────────────────────────

const deaccent = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
/** Forma comparable: sin acentos, minúsculas, solo letras/números separados por espacio. */
export const norm = (s) =>
  deaccent(String(s ?? ""))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const words = (s) => norm(s).split(" ").filter(Boolean);
const lower = (s) => s.toLocaleLowerCase("es");
const upperFirst = (s) => (s ? s.charAt(0).toLocaleUpperCase("es") + s.slice(1) : s);
const tidy = (s) =>
  s
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:?!)])/g, "$1")
    .replace(/([¿¡(])\s+/g, "$1")
    .replace(/^[\s,.;:\-–/]+|[\s,;:\-–/]+$/g, "")
    .trim();

// ───────────────────────── vocabularios ─────────────────────────

// Nombres de pila (se usan para reconocer "Apellido Nombre" y nombres dentro del título).
const GIVEN = new Set(
  `adrian agustina alain alberto alejandra alejandro alenka alfonso alfredo alma ana analia andre andrea andreas andres
  angel annie antoni antonio ariana arnaldo aurora avgi beatrice beatriz benjamin benno bettina bruno camila carlos
  carmen carolina catherine cesar christiane chus clara claudia clemencia colette cristian daiana damian daniel daniela
  dario david debora diana didier dolores domenico domingo donald eduardo elena eliana elizabeth emiliano emilio enrique
  eric erica esteban eugenio eulalia eva fabian federico felix fernanda fernando flory frances francisco francoise
  gabriela gela georges gerardo gisela gloria graciela gregorio guillermo gustavo haydee hebe hector hermann herve hugo
  ignacio ines irene isabel isidoro jacobo jacques james jan javier jean jeanclaude jeanine jeanne jesus jo joana joel
  john jonathan jorge jose josep juan judith julia juliana julio karina laura leandro leonard leonardo leopoldo leticia
  lia lila lilia liliana liora lierni lucia luciano luis luisa lynn mabel madeleine manuel marcela marcelo margaret
  margot maria maris marie marilia marina mario marisol marta martin massimo matias maud mauricio mauro maxine meg melanie
  melisa melissa michael miguel mikkel mirta mladen monica monique moty nadia nadina nestor nidia nora norberto norma
  ofelia olga omar oscar osvaldo pablo pamela patricia patrick paul paula peggy penelope peter philippe pierre
  pura rafael ramon raquel raul regina renata rene ricardo robert roberto rodolfo rodrigo rosa rudi ruth sally sandor
  santiago sebastian serge sergio sigmund silvia slavoj sofia solana stella stuart susana sylvie teresa thamy thomas
  valeria vanina vicente victoria viviana walter wilfred yago yanela
  adriana agustin alejo alicia alvaro amalia andrea angela anna anne araceli ariel armando arturo bernardo carina carola
  cecilia celia christian claude claudio cristina cristobal dante deborah delia denis diego dominique edgar edith
  elisabet elisabeth elsa emanuel emma emmanuel enzo ernest ernesto estela esther eugenia ezequiel fabiana fabio facundo
  felipe flavia florencia franz frederic gaston gennie gerard german gilberto gilles gonzalo guillermina harold heinz
  helene henri herbert hernan hilda horacio humberto isaac ivan jacqueline jaime jeronimo jimena joaquin johan
  jorgelina josefina juana julian karl kurt lautaro leonor lidia lorena lorenzo louis lourdes luc lucas luciana
  lucrecia magdalena manuela marc marcel marcos margarita mariana mariano mariela mateo maximiliano michel michele
  miriam natalia nelida nelson nicolas nicole octavio olivier otto patricio pedro philip piera rachel ramiro rebeca
  richard rocio rogelio roland roxana ruben samuel sandra sara sarah silvina silvio simone sonia sophie steven susan
  tamara teodoro thierry tomas ulises valentina veronica vincent wilhelm william wolfgang ximena yolanda`.split(/\s+/)
);
// Nombres de pila que también son palabras corrientes: no bastan para poner mayúscula dentro de un título.
const COMMON_GIVEN = new Set(["rosa", "dolores", "aurora", "pura", "victoria", "gloria", "clemencia", "santiago", "pilar", "regina", "stella", "maris", "salvador"]);

// Partículas que pueden ir dentro de un nombre propio.
const PARTICLES = new Set(["de", "del", "la", "las", "los", "y", "e", "van", "von", "der", "da", "di", "le", "du", "dos", "das"]);

// Palabras que delatan que un "autor" es en realidad texto del título u otra cosa.
const AUTHOR_JUNK =
  /\b(su|sus|sobre|para|historia|terror|fascinaci[oó]n|femenino|cl[ií]nica|juego|educaci[oó]n|aislamiento|escritos|irracionalidad|mutaci[oó]n|moral|religiosa|aportes|fundamentales|editorial|tapa|blanda|gedisa|top[ií]a|psicoan\w*|español)\b|^#/i;

// Palabras corrientes que no pueden formar parte de un nombre de persona.
const STOP = new Set(
  `el la los las lo un una unos unas en con por para sobre que su sus al a entre sin desde hacia como mi tu no es se ni
  o u ante tras segun mas muy del cuando donde quien cual este esta ese esa otro otra todo toda nuevo nueva vol tomo`.split(/\s+/)
);

// Siglas conocidas (clave en forma `norm`).
const ACRONYMS = new Map(
  ["tdah", "tea", "toc", "add", "adhd", "adl", "tat", "prad", "eol", "apa", "amp", "lgbt", "lgbtiq", "tv", "dsm", "ipa", "unam", "ae", "sxxi", "aa", "vv"].map(
    (a) => [a, a.toUpperCase()]
  )
);

// Nombres propios que conservan mayúscula dentro de un título en español (clave `norm`).
const PROPER = new Set(
  `freud sigmund lacan jacques alain miller klein melanie winnicott bion wilfred kohut ferenczi sandor green andre
  laplanche dolto mannoni maud edipo eros tanatos narciso dios mexico argentina buenos aires gaudi casals miro beethoven
  sabato joyce james heraclito turin burroughs william foucault castoriadis aulagnier marty pierre kristeva butler
  zizek meltzer anzieu spinoza nietzsche marx hegel kafka borges shakespeare hamlet sofocles antigona medea moises
  schreber dora hans europa america latinoamerica espana francia paris viena berlin occidente cristo
  rafael lopez corvo andre lacan bion`.split(/\s+/)
);
// Frases propias de varias palabras (se aplican después de pasar a minúsculas).
const PROPER_PHRASES = [
  "Buenos Aires",
  "Escuela de la Orientación Lacaniana",
  "Escuela Orientación Lacaniana",
  "Asociación Psicoanalítica Argentina",
  "Siglo XXI",
];

// Disparadores de número romano en la palabra siguiente.
const ROMAN_TRIGGERS = new Set(["siglo", "tomo", "vol", "volumen", "seminario", "libro", "parte", "problematicas", "capitulo"]);
const ROMAN = /^(x{0,3})(ix|iv|v?i{0,3})$/i;

// Editoriales conocidas: forma `norm` → nombre canónico.
const PUBLISHERS = new Map([
  ["letra viva", "Letra Viva"],
  ["letra viva ediciones", "Letra Viva"],
  ["editorial letra viva", "Letra Viva"],
  ["xoroi", "Xoroi Edicions"],
  ["xoroi edicions", "Xoroi Edicions"],
  ["xoroi ediciones", "Xoroi Edicions"],
  ["grama", "Grama Ediciones"],
  ["grama ediciones", "Grama Ediciones"],
  ["editorial grama", "Grama Ediciones"],
  ["topia", "Topía Editorial"],
  ["topia editorial", "Topía Editorial"],
  ["noveduc", "Noveduc"],
  ["novedades educativas", "Noveduc"],
  ["lugar", "Lugar Editorial"],
  ["lugar editorial", "Lugar Editorial"],
  ["pensodromo 21", "Pensódromo 21"],
  ["routledge", "Routledge"],
  ["biebel", "Biebel"],
  ["biebel ediciones", "Biebel"],
  ["siglo xxi", "Siglo XXI"],
  ["siglo xxi mexico", "Siglo XXI"],
  ["sxxi", "Siglo XXI"],
  ["gedisa", "Gedisa"],
  ["biblos", "Biblos"],
  ["paradiso editores", "Paradiso Editores"],
  ["zuramerica", "Zuramérica"],
  ["caligrama", "Caligrama"],
  ["por el gusto de saber ac", "Por el Gusto de Saber"],
  ["herder editorial s l", "Herder"],
  ["herder", "Herder"],
  ["ediciones navarra", "Ediciones Navarra"],
  ["apa asociacion psicoanalitica argentina", "APA"],
  ["apa", "APA"],
  ["editores de textos mexicanos sa de cv", "Editores de Textos Mexicanos"],
]);
const PUBLISHER_RE = new RegExp(
  `(${[...new Set([...PUBLISHERS.keys()].map((k) => k.split(" ").map((w) => w.replace(/[aeiou]/g, "[$&áéíóú]")).join("[\\s.-]*")))]
    .sort((a, b) => b.length - a.length)
    .join("|")})`,
  "i"
);

export function cleanEditorial(e) {
  if (!e) return null;
  let t = e.replace(/\s+en espa[nñ]ol$/i, "").replace(/\s*-\s*m[eé]xico$/i, " mexico").trim();
  if (/^s\/?d$/i.test(t)) return null;
  return PUBLISHERS.get(norm(t)) ?? PUBLISHERS.get(norm(t.replace(/^editorial\s+/i, ""))) ?? t;
}

// ───────────────────────── tokens ─────────────────────────

/** Divide en palabras conservando el separador que precede a cada una. */
function tokenize(s) {
  const re = /[\p{L}\p{N}'’]+(?:-[\p{L}\p{N}'’]+)*/gu;
  const out = [];
  let prev = 0;
  for (let m; (m = re.exec(s)); ) {
    let w = m[0];
    let end = m.index + w.length;
    if (w.length === 1 && s[end] === ".") (w += "."), end++;
    out.push({ sep: s.slice(prev, m.index), word: w });
    prev = end;
  }
  return { toks: out, tail: s.slice(prev) };
}
const untokenize = (toks, tail = "") => toks.map((t) => t.sep + t.word).join("") + tail;
const isStrongSep = (sep) => /[-–/,.:;?!()]|\s{2,}/.test(sep);
// Inicial: "J.", "J.H." o una mayúscula suelta ("Emiliano G"); una "s" minúscula suelta no lo es.
const isInitial = (w) => /^\p{L}\.$/u.test(w) || /^\p{Lu}$/u.test(w) || /^(\p{L}\.){2,}$/u.test(w);

// ───────────────────────── autores ─────────────────────────

/** Mayúsculas de nombre propio: "jean-claude" → "Jean-Claude", "DE LA FUENTE" → "de la Fuente". */
function nameCase(s) {
  const { toks, tail } = tokenize(s);
  toks.forEach((t, i) => {
    const n = norm(t.word);
    if (i > 0 && PARTICLES.has(n) && t.word.length <= 3) return void (t.word = lower(t.word));
    if (n === "otros") return void (t.word = "otros");
    if (isInitial(t.word)) return void (t.word = t.word.toUpperCase());
    t.word = t.word
      .split("-")
      .map((p) => {
        const mixed = p !== lower(p) && p !== p.toLocaleUpperCase("es") && p.slice(1) !== lower(p.slice(1));
        if (mixed) return p; // McDonald, DeVos…
        const q = lower(p).replace(/^(\p{L})['’](\p{L})/u, (_, a, b) => `${a.toLocaleUpperCase("es")}'${b.toLocaleUpperCase("es")}`);
        return upperFirst(q);
      })
      .join("-");
  });
  return untokenize(toks, tail).replace(/\s+/g, " ").trim();
}

const firstWord = (s) => words(s)[0] ?? "";
const isGiven = (w) => GIVEN.has(norm(w)) || GIVEN.has(norm(String(w).split("-")[0]));

/** Un nombre de persona (una sola persona). strict: exige nombre de pila o inicial. */
function isPersonName(s, { strict = true } = {}) {
  if (/[()\d:;?!¿¡]/.test(s)) return false;
  const { toks } = tokenize(s);
  if (!toks.length || toks.length > 6) return false;
  if (toks.some((t) => /\d/.test(t.word))) return false;
  const core = toks.filter((t) => !PARTICLES.has(norm(t.word)) || t.word.length > 3);
  if (!core.length || core.length > 5) return false;
  if (core.some((t) => !isInitial(t.word) && STOP.has(norm(t.word)))) return false;
  if (PARTICLES.has(norm(toks[0].word)) && toks[0].word.length <= 3) return false;
  // "De Sigmund Freud" dentro de un texto: una partícula seguida de nombre de pila no es un nombre.
  if (toks.some((t, k) => k > 0 && PARTICLES.has(norm(toks[k - 1].word)) && isGiven(t.word))) return false;
  if (!strict) return core.length <= 3;
  if (isGiven(toks[0].word) || isInitial(toks[0].word)) return true;
  // "Apellido Nombre": como mucho tres palabras, sin partículas, terminando en nombre de pila.
  return toks.length <= 4 && core.length === toks.length && isGiven(toks.at(-1).word);
}

/** "Apellido, Nombre" o "Apellido Nombre" → "Nombre Apellido" cuando es seguro. */
function reorderPerson(s, flags) {
  const parts = s.split(/\s*,\s*/).filter(Boolean);
  if (parts.length === 2) {
    const [left, right] = parts;
    const rt = tokenize(right).toks;
    const onlyGiven = rt.length > 0 && rt.every((t, k) => isGiven(t.word) || isInitial(t.word) || (k > 0 && PARTICLES.has(norm(t.word))) || (k > 0 && /^pilar$/i.test(t.word)));
    const lt = tokenize(left).toks;
    const leftIsGiven = GIVEN.has(norm(lt[0]?.word ?? "")); // "David-Menard" cuenta como apellido
    const rightStartsGiven = isGiven(rt[0]?.word ?? "") || isInitial(rt[0]?.word ?? "");
    if (onlyGiven && (!leftIsGiven || rt.length === 1)) return `${right} ${left}`; // "Rey, Ricardo Juan", "Martín Hernández, Javier"
    if (rightStartsGiven && lt.length >= 2 && isPersonName(left, { strict: false }) && (leftIsGiven || isInitial(lt[0].word))) return null; // dos personas
    if (rightStartsGiven && lt.length === 1 && !leftIsGiven) return `${right} ${left}`; // "Slomianski, Liora Stavchansky"
    flags.push(`orden del autor dudoso («${s}»)`);
    return s;
  }
  if (parts.length > 2) return null; // lista
  // Sin coma: "Levin Esteban" → "Esteban Levin"; "Bolpe María Del Pilar" → "María del Pilar Bolpe".
  const { toks } = tokenize(s);
  if (toks.length < 2 || isGiven(toks[0].word) || isInitial(toks[0].word)) return s;
  const i = toks.findIndex((t, k) => k > 0 && isGiven(t.word));
  if (i < 0) return s;
  const rest = toks.slice(i);
  if (!rest.every((t, k) => isGiven(t.word) || isInitial(t.word) || PARTICLES.has(norm(t.word)) || (k > 0 && /^pilar$/i.test(t.word)))) return s;
  const head = toks.slice(0, i).map((t) => t.word).join(" ");
  return `${rest.map((t) => t.word).join(" ")} ${head}`;
}

const joinList = (names) => (names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} y ${names.at(-1)}`);

/**
 * Limpia el campo autor. Devuelve { author, flags }.
 * author = null si no hay o si lo que viene no es fiable.
 */
export function cleanAuthor(raw) {
  const flags = [];
  if (!raw || !raw.trim()) return { author: null, flags };
  let a = raw.replace(/\s+/g, " ").trim();

  // "X, de Apellido, Nombre. Editorial…" → quedarse con lo que sigue a ", de".
  const de = a.match(/,\s*de\s+(.+)$/i);
  if (de) a = de[1];
  // Metadatos de Mercado Libre pegados al nombre.
  a = a
    .replace(/\s*\((libro|ingl[eé]s|tapa dura|tapa blanda|usado)\)/gi, "")
    .replace(/[.,]?\s*\b(editorial|top[ií]a editorial|lugar editorial|serie|colecci[oó]n|vol\.|tapa|en espa[nñ]ol|espa[nñ]ol)\b.*$/i, "")
    .replace(/\.?\s*\b(n\/a|tiene|no aplica)\b.*$/i, "")
    .replace(/\s*\((libro|ingl[eé]s|tapa dura)\)/gi, "")
    .replace(/\s*\/\s*noveduc$/i, "")
    .trim();

  if (/\.\.\.|…/.test(a)) {
    flags.push(`autor incompleto («${raw}»)`);
    a = a.replace(/[,\s]*(\.\.\.|…)\s*$/, "");
  }
  a = a.replace(/\.{2,}/g, ".");

  if (!a || AUTHOR_JUNK.test(a) || /^(blanda|tapa blanda)$/i.test(a)) {
    const tail = a.match(/\bde\s+([^,.]+)$/i);
    if (tail && isPersonName(tail[1]) && !AUTHOR_JUNK.test(tail[1])) {
      flags.push(`autor sacado de un texto mezclado («${raw}»)`);
      a = tail[1];
    } else {
      flags.push(`autor no fiable, descartado («${raw}»)`);
      return { author: null, flags };
    }
  }
  if (/^(aa\.?\s*vv\.?|vvaa\.?)(\s*es varios\.?)?$/i.test(a)) return { author: "AA. VV.", flags };
  a = a.replace(/\baa\.?\s*vv\.?/gi, "AA. VV.");
  if (/\p{L}\.\p{L}{2,}/u.test(a) || /,\S/.test(a)) {
    flags.push(`autor con formato raro («${raw}»)`);
    return { author: nameCase(a.replace(/\s*,\s*/g, ", ")), flags };
  }

  // Iniciales pegadas: "J.h." → "J. H."
  a = a.replace(/\b(\p{L})\.(?=\p{L}\b)/gu, "$1. ");
  // Punto final sobrante (pero no el de una inicial: "Liliana V.").
  a = a.replace(/(\p{L}{2,})\.$/u, "$1").replace(/\s*\(compilador(a|es|as)\)\.?/i, " (comp.)").trim();

  a = nameCase(a);

  // Varias personas separadas por "/", " - ", ";" o " y ".
  const people = a.split(/\s*(?:\/|;|\s-\s|\sy\s)\s*/).filter(Boolean);
  const hasOthers = /\by otros$/i.test(a);
  if (people.length > 1 || hasOthers) {
    const names = people.flatMap((p) => (p === "otros" ? [] : p.split(/\s*,\s*/))).map((p) => reorderPerson(p, flags) ?? p);
    if (hasOthers) return { author: `${names.join(", ")} y otros`, flags };
    return { author: joinList(names), flags };
  }
  const re = reorderPerson(a, flags);
  if (re === null) return { author: joinList(a.split(/\s*,\s*/)), flags };
  a = re;

  const n = tokenize(a).toks.length;
  if (n === 1) flags.push(`autor con un solo nombre («${a}»)`);
  else if (isGiven(tokenize(a).toks[0].word) && isGiven(tokenize(a).toks.at(-1).word) && n === 3) flags.push(`orden del autor dudoso («${a}»)`);
  return { author: a, flags };
}

// ───────────────────────── títulos ─────────────────────────

const EDITION = /\s*\(?\b\d+\s*(?:[ªºa°]|da|ra|ta|va|ma)?\.?\s*(?:ed\b\.?|edici[oó]n\b\.?)\)?/gi;
const MARKERS = /\s*\((?:libro|gr|ne|lu|usado|tapa dura|tapa blanda|ingl[eé]s|versi[oó]n en ingl[eé]s|sku\d*)\)|\s+#\w+\b|\s+sku\d+\b/gi;
const META_AFTER_DE = /editorial|vol\.|tapa|edici[oó]n|espa[nñ]ol|ingl[eé]s|serie|colecci[oó]n|\((?:19|20)\d\d\)|\b(?:19|20)\d\d\b/i;

/** Corta el bloque de metadatos estilo Mercado Libre (", de Autor. Editorial X, Tapa Blanda (2025)"). */
function cutMetadata(t, knownAuthor) {
  let cut = t.length;
  for (const m of t.matchAll(/,\s*de\s+/gi)) {
    const rest = t.slice(m.index + m[0].length);
    const chunk = rest.split(/[.,]\s/)[0];
    if (META_AFTER_DE.test(rest) || (knownAuthor && authorish(chunk, knownAuthor)) || isPersonName(chunk)) {
      cut = Math.min(cut, m.index);
      break;
    }
  }
  const patterns = [
    /[.,]?\s+editorial\s+\S/i,
    /,\s*vol\.\s/i,
    /,?\s*\btapa\s+(blanda|dura|pasta|r[uú]stic)/i,
    /,?\s+en\s+espa[nñ]ol\b/i,
    /,?\s+en\s+ingl[eé]s\b/i,
    /,\s*edici[oó]n\s+\d/i,
    /\s*\((?:19|20)\d\d\)\s*$/,
    /\s*[-–]\s*blanda\s*$/i,
  ];
  for (const p of patterns) {
    const m = t.match(p);
    if (m && m.index >= 3) cut = Math.min(cut, m.index);
  }
  return t.slice(0, cut);
}

/** Palabras del autor (para reconocer el nombre dentro del título). */
function authorTokens(author) {
  return new Set(words(author).filter((w) => !PARTICLES.has(w) && w.length > 1));
}
function classify(word, tokSet) {
  const n = norm(word);
  if (!n) return null;
  if (tokSet.has(n) || (n.includes(" ") && n.split(" ").every((p) => tokSet.has(p)))) return "a";
  if (PARTICLES.has(n) || n === "otros") return "p";
  if (isInitial(word)) return "i";
  if (n.length >= 3 && [...tokSet].some((t) => t.length > n.length && t.startsWith(n))) return "prefix";
  return null;
}
/** ¿El texto es (casi) solo el nombre del autor? Admite una última palabra truncada. */
function authorish(s, author) {
  const set = authorTokens(author);
  const { toks } = tokenize(s);
  if (!toks.length) return false;
  let hits = 0;
  for (const [i, t] of toks.entries()) {
    const c = classify(t.word, set);
    if (!c) return false;
    if (c === "prefix" && i !== toks.length - 1) return false;
    if (c === "a") hits++;
  }
  return hits > 0;
}

/** Quita el nombre del autor del principio, de un tramo " - " o del final del título. */
function stripAuthor(t, author, { marker = false } = {}) {
  if (!author) return t;
  const set = authorTokens(author);
  if (!set.size) return t;

  // Tramos " - " o " / " que son solo el autor.
  const segs = t.split(/\s+[-–/]\s+/);
  if (segs.length > 1) {
    const kept = segs.filter((s) => !authorish(s, author));
    if (kept.length && kept.length < segs.length) t = kept.join(" - ");
  }

  // Sufijo.
  for (let guard = 0; guard < 3; guard++) {
    const { toks, tail } = tokenize(t);
    let j = toks.length;
    let hits = 0;
    while (j > 0) {
      const c = classify(toks[j - 1].word, set);
      if (!c || (c === "prefix" && j !== toks.length)) break;
      if (c === "a") hits++;
      j--;
    }
    // La secuencia no empieza con partícula: esa partícula hace de conector ("… De Peter Blos").
    while (j < toks.length && classify(toks[j].word, set) === "p") j++;
    hits = toks.slice(j).filter((x) => classify(x.word, set) === "a").length;
    if (!hits || j === 0) break;
    let start = j;
    let connector = false;
    if (["de", "por", "by"].includes(norm(toks[j - 1].word)) && j - 1 > 0) (start = j - 1), (connector = true);
    const sep = toks[start].sep;
    const remaining = toks.slice(0, start);
    const allowed = isStrongSep(sep) || connector || hits >= 2 || marker;
    if (!allowed || !remaining.length) break;
    const keepPunct = (sep.match(/[?!]/g) || []).join("");
    t = untokenize(remaining) + keepPunct;
  }

  // En medio, entre separadores fuertes: "Eros. Tabacof, Diana: Psicosomática…", "… - Thamy Ayouch: …".
  {
    const { toks, tail } = tokenize(t);
    for (let i = 1; i < toks.length; i++) {
      if (!isStrongSep(toks[i].sep) || /[?!]/.test(toks[i].sep)) continue;
      let j = i;
      while (j < toks.length && classify(toks[j].word, set) && classify(toks[j].word, set) !== "prefix") j++;
      const run = toks.slice(i, j);
      const hits = run.filter((x) => classify(x.word, set) === "a").length;
      const after = j < toks.length ? toks[j].sep : tail;
      if (hits && j > i && j < toks.length && /[:\-–]/.test(after) && classify(run[0].word, set) !== "p") {
        toks[j].sep = after.replace(/^\s*[-–]\s*/, " - ");
        t = untokenize(toks.slice(0, i).concat(toks.slice(j)), tail);
        break;
      }
    }
  }

  // Prefijo seguido de " - " o ":".
  const { toks } = tokenize(t);
  let k = 0;
  while (k < toks.length && classify(toks[k].word, set) && classify(toks[k].word, set) !== "prefix") k++;
  const articleNext = k < toks.length && /^(el|la|los|las|lo)$/i.test(toks[k].word);
  if (k > 0 && k < toks.length - 1 && (/[-–:]/.test(toks[k].sep) || articleNext) && authorish(untokenize(toks.slice(0, k)), author))
    t = untokenize(toks.slice(k)).replace(/^[\s\-–:]+/, "");
  return t;
}

/** Busca un autor dentro del título original cuando el campo autor no sirve. */
function authorFromTitle(raw, t) {
  const tryName = (s) => {
    if (!s) return null;
    s = tidy(s.replace(/\s*\((?:gr|ne|lu|libro)\)\s*$/i, ""));
    const people = s.split(/\s*(?:\/|;|\s-\s|\sy\s|\sY\s)\s*/).filter(Boolean);
    if (people.length > 1 && people.every((p) => isPersonName(p, { strict: false })) && people.some((p) => isPersonName(p))) return s;
    if (isPersonName(s)) return s;
    const parts = s.split(/\s*,\s*/);
    if (parts.length === 2 && isPersonName(parts[0], { strict: false }) && isPersonName(parts[1]) && isGiven(firstWord(parts[1]))) return s;
    if (parts.length >= 2 && parts.every((p) => isPersonName(p) && isGiven(firstWord(p)))) return s;
    return null;
  };
  // 1) ", de Nombre Apellido." del bloque de metadatos.
  const m1 = raw.match(/,\s*de\s+(.+?)(?:,\s*vol\.|\.\s*editorial|\.\s|,\s*tapa|,\s*serie|\s+editorial\s|$)/i);
  const c1 = m1 && tryName(m1[1]);
  if (c1) return c1;
  // 2) tramos " - ": último, luego primero.
  const segs = t.split(/\s+[-–/]\s+/);
  if (segs.length > 1) {
    const c = tryName(segs.at(-1)) ?? tryName(segs[0]);
    if (c) return c;
  }
  // 3) entre paréntesis.
  for (const p of t.matchAll(/\(([^()]+)\)/g)) {
    const c = tryName(p[1]);
    if (c) return c;
  }
  // 4) tras un separador fuerte al final (". ", "? ", doble espacio).
  const marker = /\((?:gr|ne|lu)\)\s*$/i.test(t);
  const afterSep = (re) => {
    const m4 = t.match(re);
    return m4 && (tryName(m4[1]) ?? (marker && /^\p{Lu}\p{Ll}+$/u.test(m4[1].trim()) && !STOP.has(norm(m4[1])) ? m4[1].trim() : null));
  };
  const c4 = afterSep(/(?:[.?!]\s*|\s{2,})([^.?!]+?)\s*(?:\((?:gr|ne|lu)\))?\s*$/i);
  if (c4) return c4;
  // 5) "… De Nombre Apellido" al final (se prueba cada " de " empezando por la derecha).
  const plain = t.replace(/\s*\((?:gr|ne|lu)\)\s*$/i, "");
  const des = [...plain.matchAll(/\s(?:de|por)\s+/gi)].reverse();
  for (const m of des) {
    const rest = plain.slice(m.index + m[0].length).trim();
    if (rest.split(/\s+/).length > 7) break;
    const c = tryName(rest);
    if (c) return c;
  }
  // 4b) tras la última coma.
  const c4b = afterSep(/(?:[.,?!]\s*|\s{2,})([^.,?!]+?)\s*(?:\((?:gr|ne|lu)\))?\s*$/i);
  if (c4b) return c4b;
  // 6) "… Título Nombre Apellido (gr)" (con marcador de la tienda).
  const m6 = t.match(/((?:\S+\s+){1,3}\S+)\s*\((?:gr|ne|lu)\)\s*$/i);
  if (m6) {
    const ws = m6[1].split(/\s+/);
    for (let n = Math.min(4, ws.length); n >= 2; n--) {
      const c = tryName(ws.slice(-n).join(" "));
      if (c && isGiven(ws.at(-n))) return c;
    }
  }
  // 7) "… Ensayos Ricardo Klein": nombre de pila + 1–2 apellidos al final, sin preposición delante.
  const ws = plain.split(/\s+/);
  for (let n = 3; n >= 2; n--) {
    if (ws.length <= n + 1) continue;
    const before = norm(ws.at(-n - 1));
    if (STOP.has(before) || PARTICLES.has(before)) continue;
    const cand = ws.slice(-n).join(" ");
    if ((isGiven(ws.at(-n)) || isGiven(ws.at(-1))) && tryName(cand) && ws.slice(-n).every((w) => /^\p{Lu}/u.test(w))) return cand;
  }
  return null;
}

/** Corrige palabras pegadas comunes ("Enla" → "En la"). */
const GLUED = new Map([
  ["enla", "en la"],
  ["enel", "en el"],
  ["delos", "de los"],
  ["delas", "de las"],
  ["deuna", "de una"],
  ["yla", "y la"],
  ["yel", "y el"],
]);

const ENGLISH = /\b(the|of|and|to|from|an|for|with|psychoanalysis|child|lives|reading|growth|narrative|analysis|new|library|edited|teaching|series|introduction|contemporary|theory|mind|clinical|psychotherapy|self|mother|infant|between|towards?|beginning|unsticker|used)\b/gi;
const EN_SMALL = new Set(["a", "an", "the", "of", "and", "or", "to", "in", "on", "at", "for", "from", "with", "by"]);
const isEnglish = (t) => (t.match(ENGLISH) || []).length >= 2 && !/\b(el|la|los|las|del|y|en|para|con)\b/i.test(t);

/** Mayúscula inicial al estilo español: solo la primera palabra, nombres propios, siglas y romanos. */
export function sentenceCase(t, extraProper = new Set(), vocab = new Map()) {
  const { toks, tail } = tokenize(t);
  // Índices que forman "Nombre (Inicial) Apellido": se respetan con mayúscula.
  const nameIdx = new Set();
  const capOrig = (w) => /^\p{Lu}/u.test(w);
  const surnameLike = (w) => {
    const n = norm(w);
    return capOrig(w) && !STOP.has(n) && !PARTICLES.has(n) && ((vocab.get(n) ?? 0) < 3 || extraProper.has(n) || PROPER.has(n));
  };
  toks.forEach((x, i) => {
    if (!isGiven(x.word) || COMMON_GIVEN.has(norm(x.word)) || !capOrig(x.word)) return;
    let j = i + 1;
    while (j < toks.length && (isGiven(toks[j].word) || isInitial(toks[j].word)) && !/[,:;.?!]/.test(toks[j].sep.replace(/^\s+$/, ""))) j++;
    if (j < toks.length && !/[,:;?!()]|\s-\s/.test(toks[j].sep) && surnameLike(toks[j].word)) {
      for (let k = i; k <= j; k++) nameIdx.add(k);
      if (j + 1 < toks.length && !/[,:;?!()]|\s-\s/.test(toks[j + 1].sep) && surnameLike(toks[j + 1].word) && extraProper.has(norm(toks[j + 1].word))) nameIdx.add(j + 1);
    }
  });
  if (isEnglish(t)) {
    toks.forEach((x, i) => {
      const n = norm(x.word);
      if (ACRONYMS.has(n) && x.word === x.word.toUpperCase()) return;
      x.word = i > 0 && EN_SMALL.has(n) && !/[:.?!]/.test(x.sep) ? lower(x.word) : x.word.split("-").map((p) => upperFirst(lower(p))).join("-");
    });
    return untokenize(toks, tail);
  }
  toks.forEach((x, i) => {
    const n = norm(x.word);
    const prev = i > 0 ? norm(toks[i - 1].word) : "";
    const sentenceStart = i === 0 || /[.?!]\s*[¿¡"«(]?\s*$/.test(x.sep) || (/^[\s]*[¿¡]/.test(x.sep) && i === 0);
    let w;
    if (ACRONYMS.has(n)) w = ACRONYMS.get(n);
    else if (ROMAN.test(n) && n && (n.length >= 2 || ROMAN_TRIGGERS.has(prev)) && !["vi", "di", "mi"].includes(n)) w = n.toUpperCase();
    else if (ROMAN.test(n) && n === "vi" && ROMAN_TRIGGERS.has(prev)) w = "VI";
    else if (isInitial(x.word) && i > 0 && x.word.endsWith(".")) w = x.word.toUpperCase();
    else if (nameIdx.has(i)) w = x.word.split("-").map((p) => upperFirst(lower(p))).join("-");
    else {
      // Nombre de pila seguido de apellido ("Rafael E. López Corvo", "Ricardo Klein").
      const afterGiven = i > 0 && (isGiven(toks[i - 1].word) || (isInitial(toks[i - 1].word) && i > 1 && isGiven(toks[i - 2].word)));
      const isName = (p) => PROPER.has(norm(p)) || extraProper.has(norm(p)) || (isGiven(p) && i + 1 < toks.length && extraProper.has(norm(toks[i + 1].word)));
      w = x.word
        .split("-")
        .map((p) => (isName(p) || (afterGiven && !STOP.has(norm(p)) && !PARTICLES.has(norm(p)) && /^\p{Lu}/u.test(p) && extraProper.has(norm(p))) ? upperFirst(lower(p)) : lower(p)))
        .join("-");
    }
    if (sentenceStart) w = upperFirst(w);
    x.word = w;
  });
  let out = untokenize(toks, tail);
  for (const phrase of PROPER_PHRASES) out = out.replace(new RegExp(`\\b${deaccentRe(phrase)}\\b`, "gi"), phrase);
  return out;
}
function deaccentRe(s) {
  return s
    .split("")
    .map((c) => ({ a: "[aá]", e: "[eé]", i: "[ií]", o: "[oó]", u: "[uú]", A: "[AÁ]", E: "[EÉ]", I: "[IÍ]", O: "[OÓ]", U: "[UÚ]" })[c] ?? c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("");
}

const TITLE_JUNK = /\beditorial\b|\btapa\b|\bblanda\b|\bedici[oó]n\b|espa[nñ]ol|\bvol\.|\(|\)|#|\bsku\b|\bed\.?\s|\bn\/a\b|\s-\s|\/|\bedited\b/i;

/**
 * Limpia un libro: devuelve { title, author, editorial, flags }.
 */
// Apellidos que también son palabras corrientes: no se ponen en mayúscula dentro de un título.
const COMMON_SURNAMES = new Set(["blanco", "campos", "arenas", "santos", "moreno", "franco", "romano", "castro", "vargas", "gallo", "costa", "fuente", "montero", "santiago", "mantilla", "colina", "barba", "merlin", "galvan", "sierra", "monte", "font", "fine", "small", "green", "salinas", "ferro", "levy", "rossi", "palazzini", "insua", "galante", "blanca", "basso", "reid"]);

/**
 * Contexto de todo el catálogo:
 *  vocab:    cuántas veces aparece cada palabra en los títulos (para detectar palabras cortadas);
 *  surnames: apellidos de los autores del catálogo (se respetan en mayúscula dentro de un título).
 */
export function buildContext(rawBooks) {
  const vocab = new Map();
  const surnames = new Set();
  for (const b of rawBooks) {
    for (const w of new Set(words(b.title))) vocab.set(w, (vocab.get(w) ?? 0) + 1);
    const a = cleanAuthor(b.author).author;
    if (a) for (const w of words(a)) if (w.length >= 4 && !GIVEN.has(w) && !PARTICLES.has(w) && !STOP.has(w) && w !== "otros" && !COMMON_SURNAMES.has(w)) surnames.add(w);
  }
  // Una palabra que sale en 3 o más títulos es una palabra corriente ("Escuela", "Lacaniana"), no un apellido.
  for (const w of surnames) if ((vocab.get(w) ?? 0) >= 3 && !PROPER.has(w)) surnames.delete(w);
  return { vocab, surnames };
}

export function cleanBook(b, { vocab = new Map(), surnames = new Set() } = {}) {
  const flags = [];
  const raw = b.title.replace(/\s+/g, " ").trim();
  let { author, flags: aFlags } = cleanAuthor(b.author);
  flags.push(...aFlags);

  let t = raw.replace(/^libro\s*[-–]*\s*/i, "");
  t = cutMetadata(t, author);
  t = t.replace(/\s*\([^)]*$/, "");
  const hadMarker = /\((?:gr|ne|lu)\)/i.test(t);
  t = t
    .replace(/:\s*(no aplica|tiene|n\/a)\s*$/i, "")
    .replace(MARKERS, " ")
    .replace(EDITION, " ")
    .replace(/\s*\(\s*\)/g, "")
    // Guiones mal espaciados: "Política- Un…" / "-laura Capacete" (pero no "Bio- Psico-").
    .replace(/(\p{L}{2,}[^o\s])-\s+/gu, "$1 - ")
    .replace(/\s+-(\p{L})/gu, " - $1")
    // Punto pegado: "Psicosis.schejtman" → "Psicosis. schejtman"
    .replace(/(\p{L}{2,})\.(\p{L})/gu, "$1. $2")
    .replace(/\s\.(\p{L})/gu, ". $1");

  // Editorial al final del título ("- Gedisa", "Ed. Siglo Xxi", "/ Noveduc", "Editorial Topía").
  let editorial = cleanEditorial(b.editorial);
  const pubTail = new RegExp(`(?:\\s*[-–/,.]\\s*|\\s+(?:ed\\.?|editorial)\\s+|\\s+)(?:ed\\.?\\s+|editorial\\s+)?${PUBLISHER_RE.source}(?:\\s+editorial)?\\.?\\s*$`, "i");
  for (let i = 0; i < 3; i++) {
    t = t.replace(/[\s\-–/,]+$/, "").replace(/[.,]?\s*espa[nñ]ol\.?\s*$/i, "");
    const m = t.match(pubTail);
    if (!m) break;
    const strong = /[-–/,.]|\bed\b|editorial/i.test(m[0].slice(0, m[0].length - m[1].length));
    if (!strong && !/^(top[ií]a|gedisa|noveduc|conjunciones)$/i.test(m[1])) break;
    if (!editorial) editorial = cleanEditorial(m[1]);
    t = t.slice(0, m.index);
  }
  t = t.replace(/\s+conjunciones\s*$/i, "");

  // Autor: si no hay, buscarlo en el título original.
  if (!author) {
    const found = authorFromTitle(raw.replace(/^libro\s*[-–]*\s*/i, ""), t.trim());
    if (found) {
      const r = cleanAuthor(found);
      if (r.author) {
        author = r.author;
        flags.push(`autor deducido del título («${found}»)`);
      }
    }
  }
  if (!author) flags.push("sin autor");

  t = tidy(stripAuthor(tidy(t), author, { marker: hadMarker }));
  // También el autor como venía (p. ej. "Levin" cuando el limpio es "Esteban Levin").
  if (b.author && author) t = tidy(stripAuthor(t, cleanAuthor(b.author).author ?? b.author, { marker: hadMarker }));

  t = t.replace(/\.:/g, ":");
  // Tramos separados por " - " o ":" (subtítulos).
  let segs = t.split(/\s+[-–]\s+|\s*:\s+/).map((x) => tidy(x)).filter(Boolean);
  const seps = [...t.matchAll(/\s+[-–]\s+|\s*:\s+/g)].map((m) => (m[0].includes(":") ? ":" : "-"));
  // Artículo pospuesto: "Pareja Y Su Historia, La" → "La pareja y su historia".
  segs[0] = segs[0].replace(/^(.+?),\s*(el|la|los|las|lo)\.?$/i, (_, body, art) => `${art} ${body}`);
  // Subtítulo repetido: "Ciencia: El Falso Antagonismo: El Falso Antagonismo".
  const seen = new Set();
  const keep = segs.map((x) => {
    const k = norm(x);
    const dup = seen.has(k);
    seen.add(k);
    return !dup;
  });
  for (const [i, x] of segs.entries()) {
    if (i === 0 || !keep[i]) continue;
    if (isPersonName(x)) flags.push(`posible nombre de persona en el título («${x}»)`);
    else if (!x.includes(" ")) flags.push(`tramo suelto en el título («${x}»)`);
  }
  // El primer separador pasa a ser ":", los siguientes ". "; los ":" originales se respetan.
  let usedColon = false;
  t = segs
    .filter((_, i) => keep[i])
    .map((x, i, arr) => {
      if (i === 0) return x;
      const orig = seps[segs.indexOf(x) - 1] ?? "-";
      const sep = orig === ":" || !usedColon ? ": " : ". ";
      if (sep === ": ") usedColon = true;
      return sep + x;
    })
    .join("");
  // Tras ". " va mayúscula; tras ":" el sentenceCase deja minúscula.
  // Palabras pegadas.
  t = t
    .split(" ")
    .map((w) => GLUED.get(lower(w)) ?? w)
    .join(" ");
  t = tidy(t).replace(/[.,;:\s]+$/, "");

  const own = new Set(words(author ?? "").filter((w) => w.length >= 3 && !PARTICLES.has(w) && w !== "otros"));
  const title = sentenceCase(t, new Set([...surnames, ...own]), vocab);

  // ── motivos de revisión del título ──
  if (TITLE_JUNK.test(title)) flags.push("el título aún tiene restos (editorial, edición, guion o paréntesis)");
  const last = words(title).at(-1) ?? "";
  const endsRaw = norm(cutMetadata(raw, author)).endsWith(words(title).slice(-2).join(" "));
  const lastOrig = lower(tokenize(title).toks.at(-1)?.word ?? "");
  const rareLast = (vocab.get(last) ?? 0) <= 1 && !PROPER.has(last) && !ACRONYMS.has(last);
  const weirdEnd = last.length <= 4 || /[^aeiouáéíóúnsrldzyjx]$/.test(lastOrig) || /[iu]$/.test(lastOrig);
  const stopEnd = STOP.has(last) || PARTICLES.has(last);
  if (endsRaw && (stopEnd || (rareLast && (weirdEnd || (raw.length >= 57 && raw.length <= 60)))))
    flags.push("posible título cortado por Mercado Libre");
  if (author && /\s\p{L}$/u.test(author)) flags.push(`autor posiblemente cortado («${author}»)`);
  if (title.length > 80) flags.push("título muy largo");
  if (/Ã|â€|ãâ|�/.test(raw + (b.author ?? ""))) flags.push("caracteres dañados en el original (p. ej. «ãâ»): corregir a mano");
  if (author && authorish(words(title).slice(-2).join(" "), author)) flags.push("el título podría seguir incluyendo al autor");
  if (words(title).length === 1 && words(cutMetadata(raw.replace(/^libro\s*[-–]*\s*/i, ""), author)).length >= 3 && /\bde\s/i.test(raw))
    flags.push("título de una palabra tras quitar «de Autor»: confirmar que no era parte del título");

  return { title, author, editorial, flags };
}

/**
 * El mismo autor escrito de varias formas ("Jose Maria Alvarez" / "José María Álvarez"):
 * se elige la grafía más frecuente y, a igualdad, la que lleva más acentos.
 */
function authorSpellings(rawBooks, ctx) {
  const byKey = new Map();
  for (const b of rawBooks) {
    const a = cleanBook(b, ctx).author;
    if (!a) continue;
    const k = norm(a);
    const m = byKey.get(k) ?? new Map();
    m.set(a, (m.get(a) ?? 0) + 1);
    byKey.set(k, m);
  }
  const accents = (s) => (s.normalize("NFD").match(/[\u0300-\u036f]/g) || []).length;
  const out = new Map();
  for (const [k, m] of byKey) {
    const best = [...m.entries()].sort((x, y) => y[1] - x[1] || accents(y[0]) - accents(x[0]) || (y[0].includes("-") ? 1 : 0) - (x[0].includes("-") ? 1 : 0))[0][0];
    out.set(k, best);
  }
  return out;
}

// ───────────────────────── imágenes ─────────────────────────

function imageCandidates(url) {
  const big = url.replace("D_Q_NP_2X_", "D_NQ_NP_2X_").replace(/-E\.webp$/, "-O.webp");
  return big === url ? [url] : [big, url];
}

async function download(url, dest) {
  for (const candidate of imageCandidates(url)) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(candidate);
        if (!res.ok) break;
        if (!/^image\//.test(res.headers.get("content-type") ?? "")) break;
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length < 500) break;
        const tmp = `${dest}.part`;
        await fs.writeFile(tmp, buf);
        await fs.rename(tmp, dest); // sin archivos a medias
        return true;
      } catch {
        await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
      }
    }
  }
  return false;
}

async function pool(items, worker, size) {
  let i = 0;
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (i < items.length) {
        const idx = i++;
        await worker(items[idx], idx);
      }
    })
  );
}

// ───────────────────────── principal ─────────────────────────

async function main() {
  const args = process.argv.slice(2);
  const limit = Number((args.find((a) => a.startsWith("--limit=")) || "").split("=")[1]) || Infinity;
  const skipImages = args.includes("--no-images");

  const raw = JSON.parse(await fs.readFile(INPUT, "utf8")).slice(0, limit);
  await fs.mkdir(IMG_DIR, { recursive: true });

  const all = JSON.parse(await fs.readFile(INPUT, "utf8"));
  const ctx = buildContext(all);
  const spelling = authorSpellings(all, ctx);
  const books = raw.map((b) => {
    const c = cleanBook(b, ctx);
    if (c.author) c.author = spelling.get(norm(c.author)) ?? c.author;
    return {
      mlId: b.id,
      slug: b.slug,
      title: c.title,
      originalTitle: b.title,
      author: c.author,
      originalAuthor: b.author ?? null,
      editorial: c.editorial,
      price: b.price,
      originalPrice: b.originalPrice,
      currency: "MXN",
      // La portada se nombra por el id de Mercado Libre: no cambia aunque cambie el slug.
      image: null,
      sourceImage: b.image,
      mlUrl: b.mlUrl,
      needsReview: c.flags,
    };
  });

  let ok = 0;
  const failed = [];
  if (!skipImages) {
    await pool(
      books,
      async (b, idx) => {
        const file = `${b.mlId}.webp`;
        const dest = path.join(IMG_DIR, file);
        const exists = await fs.access(dest).then(
          () => true,
          () => false
        );
        if (exists || (b.sourceImage && (await download(b.sourceImage, dest)))) {
          b.image = `/libros/${file}`;
          ok++;
        } else {
          failed.push(b.mlId);
          b.needsReview.push("sin portada (falló la descarga)");
        }
        if ((idx + 1) % 100 === 0) console.log(`  imágenes: ${idx + 1}/${books.length}`);
      },
      CONCURRENCY
    );
  }

  await fs.writeFile(OUTPUT, JSON.stringify(books, null, 2) + "\n");

  const review = books.filter((b) => b.needsReview.length);
  const SECTIONS = [
    ["SIN AUTOR", (f) => f.some((x) => x === "sin autor")],
    ["TÍTULO DUDOSO", (f) => f.some((x) => /título|tramo/.test(x) && !/deducido del título/.test(x))],
    ["AUTOR DUDOSO", (f) => f.some((x) => /^autor|orden del autor/.test(x) && !/deducido/.test(x))],
    ["AUTOR SACADO DEL TÍTULO ORIGINAL (probablemente bien; confirmar)", () => true],
    ["SIN PORTADA", () => true],
  ];
  const lines = [
    `# Libros para revisar a mano: ${review.length} de ${books.length}`,
    `# Generado por scripts/prepare-catalog.mjs. No se inventó ningún dato: lo que falta, falta.`,
    `# Cada libro aparece una vez, en la primera sección que le corresponde; "motivos" los lista todos.`,
    "",
  ];
  const placed = new Set();
  for (const [name, test] of SECTIONS) {
    const group = review.filter((b) => !placed.has(b) && (name === "SIN PORTADA" ? b.needsReview.some((x) => /portada/.test(x)) : test(b.needsReview)));
    if (!group.length) continue;
    lines.push(`════════ ${name} (${group.length}) ════════`, "");
    for (const b of group) {
      placed.add(b);
      lines.push(
        `[${b.mlId}] ${b.title}`,
        `  título original: ${b.originalTitle}`,
        `  autor:           ${b.author ?? "—"}${b.originalAuthor !== b.author ? `   (original: ${b.originalAuthor ?? "—"})` : ""}`,
        `  motivos:         ${b.needsReview.join("; ")}`,
        ""
      );
    }
  }
  await fs.writeFile(REVIEW, lines.join("\n"));

  console.log(`Libros: ${books.length} | imágenes OK: ${ok} | fallidas: ${failed.length} | para revisar: ${review.length}`);
  if (failed.length) console.log("Sin imagen:", failed.join(", "));
  console.log(`Escrito: ${OUTPUT} y ${REVIEW}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
