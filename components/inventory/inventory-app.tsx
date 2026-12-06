"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, CircleAlert, CircleCheck, Minus, PackageMinus, PackagePlus, Plus, Search, Trash2, Undo2, WifiOff, X } from "lucide-react";
import BarcodeScanner from "@/components/inventory/barcode-scanner";
import CongressPanel from "@/components/inventory/congress-panel";
import HistoryPanel from "@/components/inventory/history-panel";
import { formatMXN } from "@/lib/format";
import { kindLabel, MAX_BATCH_LINES, MAX_LINE_QUANTITY, type Congress, type CongressDetail, type CongressSummary, type InventoryBatchResult, type InventoryBook, type InventoryKind, type InventoryLineError } from "@/lib/inventory";
import { cacheBook, cachedBook, loadDevice, loadDraft, loadQueue, looksLikeCode, newBatchKey, saveDevice, saveDraft, saveQueue, type DraftLine, type QueuedBatch } from "@/lib/inventory-client";

type Mode = InventoryKind | "consulta";
type Tab = "escanear" | "congresos" | "historial";
type Notice = { tone: "ok" | "error" | "info"; text: string } | null;

const modes: { id: Mode; label: string; hint: string }[] = [
  { id: "entrada", label: "Entrada", hint: "Llegaron libros: se suman al inventario." },
  { id: "salida_congreso", label: "Salida a congreso", hint: "Se descuentan del inventario principal al registrar." },
  { id: "regreso_congreso", label: "Regreso", hint: "Lo que volvió del congreso se suma de nuevo." },
  { id: "consulta", label: "Consulta", hint: "Escanea para ver existencias, precio y si hay piezas en un congreso." },
];
const pieces = (lines: { quantity: number }[]) => lines.reduce((sum, line) => sum + line.quantity, 0);
const subscribeNothing = () => () => {};

/** Monta la app solo en el navegador: el borrador y la cola viven en el teléfono (localStorage). */
export default function InventoryApp(props: { initialCongresses: CongressSummary[]; databaseReady: boolean }) {
  const isClient = useSyncExternalStore(subscribeNothing, () => true, () => false);
  if (!isClient) return <div className="container-page max-w-xl py-10 text-center text-muted">Cargando inventario…</div>;
  return <InventoryWorkspace {...props} />;
}

function InventoryWorkspace({ initialCongresses, databaseReady }: { initialCongresses: CongressSummary[]; databaseReady: boolean }) {
  const draft = useMemo(() => loadDraft(), []);
  const [tab, setTab] = useState<Tab>("escanear");
  const [mode, setMode] = useState<Mode>(draft?.kind || "entrada");
  const [congresses, setCongresses] = useState(initialCongresses);
  const [congressId, setCongressId] = useState(draft?.congressId || initialCongresses.find((congress) => congress.status === "abierto")?.id || "");
  const [lines, setLines] = useState<DraftLine[]>(draft?.lines || []);
  const [queue, setQueue] = useState<QueuedBatch[]>(() => loadQueue());
  const [device, setDevice] = useState(() => loadDevice());
  const [notice, setNotice] = useState<Notice>(null);
  const [pick, setPick] = useState<{ title: string; books: InventoryBook[] } | null>(null);
  const [notFound, setNotFound] = useState<string | null>(null);
  const [inspected, setInspected] = useState<InventoryBook | null>(null);
  const [manual, setManual] = useState("");
  const [searching, setSearching] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [detail, setDetail] = useState<CongressDetail | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const inFlight = useRef(new Set<string>());
  const queueRef = useRef(queue);

  const openCongresses = congresses.filter((congress) => congress.status === "abierto");
  const congress = congresses.find((item) => item.id === congressId) || null;
  const needsCongress = mode === "salida_congreso" || mode === "regreso_congreso";
  const draftKind: InventoryKind = mode === "consulta" ? "entrada" : mode;

  // El borrador y la cola sobreviven a recargas y a que se cierre el navegador.
  useEffect(() => { saveDraft({ kind: draftKind, congressId, lines }); }, [draftKind, congressId, lines]);
  useEffect(() => { saveQueue(queue); queueRef.current = queue; }, [queue]);
  useEffect(() => { saveDevice(device); }, [device]);

  const expire = useCallback(() => setSessionExpired(true), []);

  const reloadCongresses = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/inventory/congresses", { cache: "no-store" });
      if (response.status === 401) { expire(); return; }
      const data = await response.json();
      if (response.ok) setCongresses(data.congresses);
    } catch { /* sin conexión: se conserva la lista anterior */ }
  }, [expire]);

  const loadDetail = useCallback(async (id: string) => {
    try {
      const response = await fetch(`/api/admin/inventory/congresses?id=${encodeURIComponent(id)}`, { cache: "no-store" });
      if (response.status === 401) { expire(); return; }
      const data = await response.json();
      setDetail(response.ok ? data.congress : null);
    } catch { /* sin conexión */ }
  }, [expire]);

  // Para regresos se muestra lo que sigue en el congreso y se evita regresar de más.
  useEffect(() => {
    if (mode !== "regreso_congreso" || !congressId) return;
    let cancelled = false;
    void (async () => { await Promise.resolve(); if (!cancelled) await loadDetail(congressId); })();
    return () => { cancelled = true; };
  }, [mode, congressId, loadDetail]);
  const held = useMemo(() => new Map((mode === "regreso_congreso" && detail?.id === congressId ? detail.lines : []).map((line) => [line.bookId, line])), [mode, detail, congressId]);

  const send = useCallback(async (batch: QueuedBatch) => {
    if (inFlight.current.has(batch.key)) return;
    inFlight.current.add(batch.key);
    setQueue((current) => current.map((item) => (item.key === batch.key ? { ...item, status: "enviando", error: undefined } : item)));
    const update = (patch: Partial<QueuedBatch>) => setQueue((current) => current.map((item) => (item.key === batch.key ? { ...item, ...patch } : item)));
    try {
      const response = await fetch("/api/admin/inventory/batch", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: batch.key, kind: batch.kind, congressId: batch.congressId, note: batch.note, actor: batch.actor, lines: batch.lines.map((line) => ({ bookId: line.book.id, quantity: line.quantity })) }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        const result = data.result as InventoryBatchResult;
        setQueue((current) => current.filter((item) => item.key !== batch.key));
        setNotice({ tone: "ok", text: `${kindLabel[batch.kind]} registrada: ${pieces(result.lines)} pieza(s)${batch.congressName ? ` · ${batch.congressName}` : ""}.` });
        void reloadCongresses();
        if (batch.kind === "regreso_congreso" && batch.congressId) void loadDetail(batch.congressId);
      } else if (response.status === 401) { update({ status: "pendiente", error: "Tu sesión terminó. Vuelve a entrar; el lote se enviará después." }); setNotice(null); expire(); }
      else if (response.status === 400 || response.status === 409) {
        update({ status: "rechazado", error: data.error || "El lote fue rechazado.", lineErrors: data.lineErrors as InventoryLineError[] | undefined });
        setNotice({ tone: "error", text: "El lote no se registró. Revísalo en «Lotes por enviar»." });
      } else {
        update({ status: "pendiente", error: data.error || "El servidor no respondió; se reintentará." });
        setNotice({ tone: "info", text: "El lote quedó guardado en el teléfono y se reintentará solo." });
      }
    } catch {
      update({ status: "pendiente", error: "Sin conexión; se enviará en cuanto vuelva la señal." });
      setNotice({ tone: "info", text: "Sin conexión: el lote quedó guardado en el teléfono y se enviará al volver la señal." });
    } finally { inFlight.current.delete(batch.key); }
  }, [expire, loadDetail, reloadCongresses]);

  // Reintentos: al recuperar la señal y cada 30 segundos mientras haya lotes pendientes.
  useEffect(() => {
    const flush = () => { for (const batch of queueRef.current) if (batch.status === "pendiente") void send(batch); };
    const goOnline = () => { setOnline(true); flush(); };
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline); window.addEventListener("offline", goOffline);
    const timer = setInterval(() => { if (navigator.onLine) flush(); }, 30000);
    const first = setTimeout(flush, 500);
    return () => { window.removeEventListener("online", goOnline); window.removeEventListener("offline", goOffline); clearInterval(timer); clearTimeout(first); };
  }, [send]);

  function addLine(book: InventoryBook, quantity = 1) {
    setLines((current) => {
      const existing = current.find((line) => line.book.id === book.id);
      if (existing) return current.map((line) => (line.book.id === book.id ? { book, quantity: Math.min(MAX_LINE_QUANTITY, line.quantity + quantity) } : line));
      if (current.length >= MAX_BATCH_LINES) { setNotice({ tone: "error", text: `Un lote admite ${MAX_BATCH_LINES} títulos. Registra este y empieza otro.` }); return current; }
      return [{ book, quantity }, ...current];
    });
  }
  function takeBook(book: InventoryBook, fromCache = false) {
    setPick(null); setNotFound(null);
    if (mode === "consulta") { setInspected(book); return; }
    addLine(book);
    setNotice({ tone: "ok", text: `+1 ${book.title}${fromCache ? " (sin conexión, datos guardados en el teléfono)" : ""}` });
  }

  async function lookup(raw: string) {
    const value = raw.trim();
    if (!value) return;
    setNotice(null); setPick(null); setNotFound(null); setSearching(true);
    const isCode = looksLikeCode(value);
    const code = value.replace(/[\s-]/g, "").toUpperCase();
    try {
      const response = await fetch(`/api/admin/inventory/lookup?${isCode ? `code=${encodeURIComponent(code)}` : `q=${encodeURIComponent(value)}`}`, { cache: "no-store" });
      if (response.status === 401) { expire(); return; }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo buscar.");
      const books = data.books as InventoryBook[];
      if (isCode && books.length === 1) { cacheBook(code, books[0]); takeBook(books[0]); }
      else if (books.length) setPick({ title: isCode ? `Varios libros tienen el código ${code}; elige uno` : `Resultados para «${value}»`, books });
      else if (isCode) setNotFound(code);
      else setNotice({ tone: "info", text: `No hay libros que coincidan con «${value}».` });
      setManual("");
    } catch (error) {
      const cached = isCode ? cachedBook(code) : null;
      if (cached) { takeBook(cached, true); setManual(""); }
      else setNotice({ tone: "error", text: navigator.onLine ? (error instanceof Error ? error.message : "No se pudo buscar.") : "Sin conexión, y este libro no se había escaneado antes en este teléfono. Intenta cuando vuelva la señal." });
    } finally { setSearching(false); }
  }

  const warnings = useMemo(() => {
    const map = new Map<string, string>();
    for (const line of lines) {
      if (mode === "salida_congreso" && line.quantity > line.book.stock) map.set(line.book.id, line.book.stock ? `Solo hay ${line.book.stock} en inventario.` : "Sin existencias en inventario.");
      if (mode === "regreso_congreso" && detail?.id === congressId) {
        const outstanding = held.get(line.book.id)?.outstanding || 0;
        if (line.quantity > outstanding) map.set(line.book.id, outstanding ? `Solo faltan por regresar ${outstanding}.` : "No está pendiente en este congreso.");
      }
    }
    return map;
  }, [lines, mode, held, detail, congressId]);

  const canSubmit = mode !== "consulta" && lines.length > 0 && warnings.size === 0 && (!needsCongress || Boolean(congress && congress.status === "abierto"));

  function submit() {
    if (!canSubmit) return;
    const batch: QueuedBatch = { key: newBatchKey(), kind: draftKind, ...(needsCongress && congress ? { congressId: congress.id, congressName: congress.name } : {}), ...(device ? { actor: device } : {}), lines, createdAt: new Date().toISOString(), status: "pendiente" };
    setQueue((current) => [...current, batch]);
    setLines([]); setConfirming(false); setNotice({ tone: "info", text: "Enviando lote…" });
    void send(batch);
  }
  function editRejected(batch: QueuedBatch) {
    setQueue((current) => current.filter((item) => item.key !== batch.key));
    setMode(batch.kind); if (batch.congressId) setCongressId(batch.congressId);
    setLines(batch.lines); setTab("escanear");
    setNotice({ tone: "info", text: "Corrige las líneas marcadas y vuelve a registrar el lote." });
  }

  const modeInfo = modes.find((item) => item.id === mode)!;
  const total = pieces(lines);

  return (
    <div className="min-h-dvh bg-paper pb-36">
      <header data-on-ink className="sticky top-0 z-20 bg-ink text-on-ink" style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}>
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-3">
          <Link href="/administracion" aria-label="Volver a Administración" className="grid size-11 place-items-center rounded-full hover:bg-white/10"><ArrowLeft size={20} aria-hidden="true" /></Link>
          <h1 className="flex-1 font-sans text-lg font-bold !text-on-ink">Inventario</h1>
          {!online && <span className="flex items-center gap-1 rounded-full bg-warning-soft px-2.5 py-1 text-xs font-semibold text-warning"><WifiOff size={14} aria-hidden="true" /> Sin señal</span>}
        </div>
        <nav aria-label="Secciones" className="mx-auto grid max-w-xl grid-cols-3 px-2">
          {(["escanear", "congresos", "historial"] as const).map((item) => (
            <button key={item} type="button" onClick={() => setTab(item)} aria-current={tab === item ? "page" : undefined} className={`min-h-11 border-b-2 text-sm font-semibold capitalize ${tab === item ? "border-sand text-on-ink" : "border-transparent text-on-ink-muted"}`}>{item}</button>
          ))}
        </nav>
      </header>

      <main id="contenido" className="mx-auto grid max-w-xl gap-5 px-4 py-5">
        {!databaseReady && <p role="alert" className="rounded-control bg-danger-soft p-3 text-sm text-danger">Falta conectar la base de datos (DATABASE_URL). Puedes consultar libros, pero los lotes no se guardarán hasta conectarla.</p>}
        {sessionExpired && (
          <div role="alert" className="rounded-control bg-warning-soft p-3 text-sm text-warning">
            Tu sesión terminó. Lo escaneado sigue guardado en este teléfono. <a href="/administracion/inventario" className="font-semibold underline">Volver a entrar</a>
          </div>
        )}

        {queue.length > 0 && (
          <section aria-labelledby="cola" className="grid gap-2">
            <h2 id="cola" className="font-sans text-sm font-bold uppercase tracking-wider text-muted">Lotes por enviar</h2>
            {queue.map((batch) => (
              <div key={batch.key} className={`rounded-control border p-3 text-sm ${batch.status === "rechazado" ? "border-danger/40 bg-danger-soft" : "border-line bg-surface"}`}>
                <p className="font-semibold text-ink">{kindLabel[batch.kind]}{batch.congressName ? ` · ${batch.congressName}` : ""} · {pieces(batch.lines)} pieza(s)</p>
                <p className={batch.status === "rechazado" ? "text-danger" : "text-muted"}>{batch.status === "enviando" ? "Enviando…" : batch.error || "Pendiente de envío."}</p>
                {batch.lineErrors?.length ? <ul className="mt-1 list-disc pl-5 text-danger">{batch.lineErrors.map((line) => <li key={line.bookId}>{line.title || batch.lines.find((item) => item.book.id === line.bookId)?.book.title}: {line.message}</li>)}</ul> : null}
                <div className="mt-2 flex flex-wrap gap-2">
                  {batch.status === "pendiente" && <button type="button" onClick={() => send(batch)} className="min-h-10 rounded-control bg-ink px-3 font-semibold text-on-ink">Reintentar ahora</button>}
                  {batch.status === "rechazado" && <button type="button" onClick={() => editRejected(batch)} className="min-h-10 rounded-control bg-ink px-3 font-semibold text-on-ink">Corregir</button>}
                  {batch.status !== "enviando" && <button type="button" onClick={() => setQueue((current) => current.filter((item) => item.key !== batch.key))} className="min-h-10 rounded-control border border-line-strong/50 bg-white px-3 font-semibold text-ink">Descartar</button>}
                </div>
              </div>
            ))}
          </section>
        )}

        {notice && (
          <p role="status" className={`flex items-start gap-2 rounded-control p-3 text-sm ${notice.tone === "ok" ? "bg-success-soft text-success" : notice.tone === "error" ? "bg-danger-soft text-danger" : "bg-surface text-ink"}`}>
            {notice.tone === "ok" ? <CircleCheck size={18} className="mt-px shrink-0" aria-hidden="true" /> : notice.tone === "error" ? <CircleAlert size={18} className="mt-px shrink-0" aria-hidden="true" /> : null}
            <span className="flex-1">{notice.text}</span>
            <button type="button" onClick={() => setNotice(null)} aria-label="Cerrar aviso" className="-m-1 grid size-8 place-items-center"><X size={16} aria-hidden="true" /></button>
          </p>
        )}

        {tab === "escanear" && (
          <>
            <fieldset className="grid gap-2">
              <legend className="mb-2 font-sans text-sm font-bold uppercase tracking-wider text-muted">¿Qué vas a registrar?</legend>
              <div className="grid grid-cols-2 gap-2">
                {modes.map((item) => (
                  <label key={item.id} className={`flex min-h-12 cursor-pointer items-center justify-center rounded-control border px-2 text-center text-sm font-semibold transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${mode === item.id ? "border-ink bg-ink text-on-ink" : "border-line-strong/50 bg-white text-ink"}`}>
                    <input type="radio" name="modo" value={item.id} checked={mode === item.id} onChange={() => { setMode(item.id); setInspected(null); setConfirming(false); }} className="sr-only" />
                    {item.label}
                  </label>
                ))}
              </div>
              <p className="text-sm text-muted">{modeInfo.hint}</p>
            </fieldset>

            {needsCongress && (
              openCongresses.length === 0 ? (
                <p className="rounded-control bg-warning-soft p-3 text-sm text-warning">No hay congresos abiertos. <button type="button" onClick={() => setTab("congresos")} className="font-semibold underline">Crea uno</button> para registrar salidas y regresos.</p>
              ) : (
                <label className="text-sm font-medium text-ink">Congreso
                  <select value={congress?.status === "abierto" ? congressId : ""} onChange={(event) => { setCongressId(event.target.value); setConfirming(false); }} className="mt-1 min-h-12 w-full rounded-control border border-line-strong/50 bg-white px-3 text-base text-ink">
                    <option value="" disabled>Elige el congreso</option>
                    {openCongresses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>
              )
            )}

            <BarcodeScanner onCode={lookup} />

            <form onSubmit={(event) => { event.preventDefault(); void lookup(manual); }} className="flex gap-2">
              <label className="sr-only" htmlFor="codigo">ISBN, código o título</label>
              <input id="codigo" value={manual} onChange={(event) => setManual(event.target.value)} autoComplete="off" enterKeyHint="search" placeholder="ISBN, código o título" className="min-h-12 min-w-0 flex-1 rounded-control border border-line-strong/50 bg-white px-3 text-base text-ink" />
              <button disabled={searching || !manual.trim()} aria-label="Buscar" className="grid size-12 shrink-0 place-items-center rounded-control bg-ink text-on-ink disabled:opacity-50"><Search size={20} aria-hidden="true" /></button>
            </form>

            {pick && (
              <section aria-label={pick.title} className="rounded-card border border-line bg-surface p-3 shadow-card">
                <div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold text-ink">{pick.title}</p><button type="button" onClick={() => setPick(null)} aria-label="Cerrar resultados" className="grid size-9 place-items-center"><X size={18} aria-hidden="true" /></button></div>
                <ul className="mt-2 grid gap-1">
                  {pick.books.map((book) => (
                    <li key={book.id}><button type="button" onClick={() => takeBook(book)} className="flex min-h-12 w-full items-center gap-3 rounded-control px-2 py-2 text-left hover:bg-paper">
                      <span className="min-w-0 flex-1"><b className="block truncate text-ink">{book.title}</b><span className="block truncate text-sm text-muted">{book.author} · {book.publisher}</span></span>
                      <span className="shrink-0 text-sm text-muted">{book.stock} pzas.</span>
                    </button></li>
                  ))}
                </ul>
              </section>
            )}

            {notFound && (
              <div role="alert" className="rounded-card border border-warning/40 bg-warning-soft p-4 text-sm text-warning">
                <p><b>El código {notFound} no está en el catálogo.</b> Dalo de alta primero (se abre la ficha con el ISBN ya escrito) y vuelve a escanearlo.</p>
                <div className="mt-3 flex gap-2">
                  <a href={`/administracion?nuevoIsbn=${encodeURIComponent(notFound)}`} target="_blank" rel="noopener" className="flex min-h-11 items-center rounded-control bg-ink px-3 font-semibold text-on-ink">Dar de alta el libro</a>
                  <button type="button" onClick={() => setNotFound(null)} className="min-h-11 rounded-control border border-line-strong/50 bg-white px-3 font-semibold text-ink">Cerrar</button>
                </div>
              </div>
            )}

            {mode === "consulta" && inspected && (
              <section aria-label="Libro consultado" className="rounded-card border border-line bg-surface p-5 shadow-card">
                <h2 className="font-sans text-xl font-bold text-ink">{inspected.title}</h2>
                <p className="text-muted">{inspected.author} · {inspected.publisher}{inspected.isbn ? ` · ISBN ${inspected.isbn}` : ""}</p>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-center">
                  <div className="rounded-control bg-paper p-3"><dt className="text-sm text-muted">Existencias</dt><dd className="text-2xl font-bold text-ink">{inspected.stock}</dd></div>
                  <div className="rounded-control bg-paper p-3"><dt className="text-sm text-muted">Precio</dt><dd className="text-lg font-bold text-ink">{formatMXN(inspected.price)}</dd></div>
                </dl>
                {inspected.inCongresses.length > 0 ? (
                  <ul className="mt-3 grid gap-1 text-sm text-ink">{inspected.inCongresses.map((item) => <li key={item.id}>· {item.outstanding} pieza(s) en <b>{item.name}</b></li>)}</ul>
                ) : <p className="mt-3 text-sm text-muted">No hay piezas en congresos abiertos.</p>}
              </section>
            )}

            {mode === "regreso_congreso" && detail?.id === congressId && detail.outstanding > 0 && (
              <details className="rounded-card border border-line bg-surface p-4 text-sm">
                <summary className="cursor-pointer font-semibold text-ink">Siguen en el congreso: {detail.outstanding - total > 0 ? detail.outstanding - total : 0} pieza(s) por regresar</summary>
                <ul className="mt-2 grid gap-1">{detail.lines.filter((line) => line.outstanding > 0).map((line) => {
                  const scanned = lines.find((item) => item.book.id === line.bookId)?.quantity || 0;
                  return <li key={line.bookId} className="flex justify-between gap-2"><span className="text-ink">{line.title}</span><span className="shrink-0 tabular-nums text-muted">{scanned}/{line.outstanding}</span></li>;
                })}</ul>
              </details>
            )}

            {mode !== "consulta" && (
              <section aria-labelledby="lote" className="grid gap-2">
                <div className="flex items-center justify-between">
                  <h2 id="lote" className="font-sans text-sm font-bold uppercase tracking-wider text-muted">Lote actual · {lines.length} título(s), {total} pieza(s)</h2>
                  {lines.length > 0 && <button type="button" onClick={() => { setLines([]); setConfirming(false); }} className="min-h-10 px-2 text-sm font-semibold text-accent">Vaciar</button>}
                </div>
                {lines.length === 0 ? <p className="rounded-card border border-dashed border-line-strong/50 p-6 text-center text-muted">Escanea un libro para empezar.</p> : (
                  <ul className="grid gap-2">
                    {lines.map((line) => {
                      const warning = warnings.get(line.book.id);
                      return (
                        <li key={line.book.id} className={`rounded-control border bg-surface p-3 ${warning ? "border-danger/50" : "border-line"}`}>
                          <div className="flex items-start gap-2">
                            <span className="min-w-0 flex-1"><b className="block text-ink">{line.book.title}</b><span className="block truncate text-sm text-muted">{line.book.author} · hay {line.book.stock}</span></span>
                            <button type="button" onClick={() => setLines((current) => current.filter((item) => item.book.id !== line.book.id))} aria-label={`Quitar ${line.book.title}`} className="grid size-10 shrink-0 place-items-center text-muted"><Trash2 size={18} aria-hidden="true" /></button>
                          </div>
                          <div className="mt-2 flex items-center gap-2">
                            <button type="button" aria-label="Una menos" disabled={line.quantity <= 1} onClick={() => setLines((current) => current.map((item) => (item.book.id === line.book.id ? { ...item, quantity: item.quantity - 1 } : item)))} className="grid size-11 place-items-center rounded-control border border-line-strong/50 bg-white text-ink disabled:opacity-40"><Minus size={18} aria-hidden="true" /></button>
                            <input type="number" inputMode="numeric" min={1} max={MAX_LINE_QUANTITY} value={line.quantity} aria-label={`Cantidad de ${line.book.title}`} onChange={(event) => { const value = Math.max(1, Math.min(MAX_LINE_QUANTITY, Math.floor(Number(event.target.value) || 1))); setLines((current) => current.map((item) => (item.book.id === line.book.id ? { ...item, quantity: value } : item))); }} className="h-11 w-20 rounded-control border border-line-strong/50 bg-white text-center text-lg font-bold tabular-nums text-ink" />
                            <button type="button" aria-label="Una más" onClick={() => addLine(line.book)} className="grid size-11 place-items-center rounded-control border border-line-strong/50 bg-white text-ink"><Plus size={18} aria-hidden="true" /></button>
                          </div>
                          {warning && <p className="mt-2 text-sm font-medium text-danger">{warning}</p>}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}

            <label className="text-sm text-muted">Nombre de este teléfono (aparece en el historial)
              <input value={device} onChange={(event) => setDevice(event.target.value.slice(0, 60))} placeholder="Ej. Teléfono de la librería" className="mt-1 min-h-11 w-full rounded-control border border-line-strong/50 bg-white px-3 text-base text-ink" />
            </label>
          </>
        )}

        {tab === "congresos" && <CongressPanel congresses={congresses} onChanged={reloadCongresses} onSessionExpired={expire} onCreated={(created: Congress) => { setCongressId(created.id); setNotice({ tone: "ok", text: `Congreso «${created.name}» creado. Ya puedes registrar la salida.` }); }} />}
        {tab === "historial" && <HistoryPanel congresses={congresses} onSessionExpired={expire} />}
      </main>

      {tab === "escanear" && mode !== "consulta" && lines.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 backdrop-blur" style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}>
          <div className="mx-auto grid max-w-xl gap-2 px-4 py-3">
            {confirming ? (
              <>
                <p className="text-sm text-ink">¿Registrar <b>{kindLabel[draftKind].toLowerCase()}</b> de <b>{total} pieza(s)</b> ({lines.length} título(s)){congress && needsCongress ? <> · <b>{congress.name}</b></> : null}?</p>
                <div className="flex gap-2">
                  <button type="button" onClick={submit} className="min-h-12 flex-1 rounded-control bg-accent px-4 text-base font-semibold text-white">Confirmar</button>
                  <button type="button" onClick={() => setConfirming(false)} className="min-h-12 rounded-control border border-line-strong/50 bg-white px-4 font-semibold text-ink">Revisar</button>
                </div>
              </>
            ) : (
              <>
                {!canSubmit && <p className="text-sm text-danger">{needsCongress && !(congress && congress.status === "abierto") ? "Elige un congreso abierto." : "Corrige las líneas marcadas."}</p>}
                <button type="button" disabled={!canSubmit} onClick={() => setConfirming(true)} className="flex min-h-12 items-center justify-center gap-2 rounded-control bg-ink px-4 text-base font-semibold text-on-ink disabled:opacity-50">
                  {draftKind === "entrada" ? <PackagePlus size={20} aria-hidden="true" /> : draftKind === "salida_congreso" ? <PackageMinus size={20} aria-hidden="true" /> : <Undo2 size={20} aria-hidden="true" />}
                  Registrar {kindLabel[draftKind].toLowerCase()} · {total} pieza(s)
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
