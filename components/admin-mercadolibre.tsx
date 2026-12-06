"use client";

import { useEffect, useMemo, useState } from "react";
import { ExternalLink, PlugZap, RefreshCw, Save, Search } from "lucide-react";
import { describeBookRule, MAX_ML_DISCOUNT_PCT, type MlPricingRule } from "@/lib/ml-pricing";

type LinkedBook = { id: string; title: string; itemId?: string; stock: number; price: number; mlPrice?: number; priceRule?: number | null; noSync: boolean; syncedStock?: number; syncedAt?: string };
type Status = {
  configured: boolean; connected: boolean; nickname?: string; connectedAt?: string; lastOrderPollAt?: string; redirectUri: string; webhookUrl: string;
  pricing: MlPricingRule; totalBooks: number; linked: LinkedBook[];
};
type Proposal = { bookId: string; bookTitle: string; itemId: string; itemTitle: string; matchedBy: string; mlStock: number; siteStock: number; mlPrice: number; sitePrice: number; permalink?: string; alreadyLinked: boolean; status: string };
type ItemRow = { id: string; title: string; price: number; stock: number; status: string; condition?: string; permalink?: string; thumbnail?: string; override?: "excluir" | "incluir" };
type Report = { proposals: Proposal[]; importable: ItemRow[]; excluded: ItemRow[]; siteOnly: { id: string; title: string; stock: number }[]; totalItems: number };
type ImportSummary = { created: number; skipped: { itemId: string; title: string; reason: string }[]; review: { itemId: string; title: string }[]; incomplete: { itemId: string; title: string }[]; failed: number };
type Tab = "vincular" | "importar" | "solo-ml" | "solo-tienda";

const flags: Record<string, string> = { conectado: "Cuenta de Mercado Libre conectada.", error: "No se pudo conectar con Mercado Libre. Revisa las claves y la URL de redirección.", "sin-configurar": "Faltan ML_APP_ID y ML_CLIENT_SECRET en las variables de entorno." };
const IMPORT_CHUNK = 40;
const PAGE = 100;
const money = (value?: number) => (typeof value === "number" ? value.toLocaleString("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 2 }) : "—");
const statusLabel = (status: string) => ({ active: "activa", paused: "pausada" }[status] || status);
const toggle = (set: Set<string>, key: string, on: boolean) => { const next = new Set(set); if (on) next.add(key); else next.delete(key); return next; };

export default function AdminMercadoLibre({ flag }: { flag?: string }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [tab, setTab] = useState<Tab>("importar");
  const [pickedLinks, setPickedLinks] = useState<Set<string>>(new Set());
  const [pickedImports, setPickedImports] = useState<Set<string>>(new Set());
  const [pickedDeletes, setPickedDeletes] = useState<Set<string>>(new Set());
  const [deleteWord, setDeleteWord] = useState("");
  const [stockFrom, setStockFrom] = useState<"ml" | "site">("ml");
  const [pricing, setPricing] = useState<MlPricingRule>({ enabled: false, discountPct: 0 });
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [check, setCheck] = useState<{ nickname: string; active: number; paused: number; checkedAt: string } | null>(null);
  const [filter, setFilter] = useState(""); const [shown, setShown] = useState(PAGE);
  const [busy, setBusy] = useState(""); const [message, setMessage] = useState(flag ? flags[flag] || "" : ""); const [error, setError] = useState("");

  async function load() {
    const response = await fetch("/api/admin/mercadolibre/status", { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json() as Status; setStatus(data); setPricing(data.pricing);
  }
  useEffect(() => {
    let live = true;
    fetch("/api/admin/mercadolibre/status", { cache: "no-store" }).then((response) => (response.ok ? response.json() : null)).then((data: Status | null) => { if (live && data) { setStatus(data); setPricing(data.pricing); } }).catch(() => {});
    return () => { live = false; };
  }, []);

  async function post(url: string, body?: unknown) {
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "No se pudo completar la acción.");
    return data;
  }
  async function call(kind: string, url: string, body?: unknown) {
    setBusy(kind); setError(""); setMessage("");
    try { return await post(url, body); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "No se pudo completar la acción."); return null; }
    finally { setBusy(""); }
  }

  async function review() {
    setSummary(null);
    const data = await call("review", "/api/admin/mercadolibre/link", { mode: "preview" }) as Report | null;
    if (!data) return;
    setReport(data); setPickedDeletes(new Set()); setDeleteWord("");
    setPickedLinks(new Set(data.proposals.filter((p) => !p.alreadyLinked).map((p) => `${p.bookId}|${p.itemId}`)));
    setPickedImports(new Set(data.importable.map((item) => item.id)));
    setTab(data.proposals.some((p) => !p.alreadyLinked) ? "vincular" : "importar");
  }
  async function applyLinks() {
    if (!report) return;
    const links = report.proposals.filter((p) => pickedLinks.has(`${p.bookId}|${p.itemId}`)).map((p) => ({ bookId: p.bookId, itemId: p.itemId }));
    const data = await call("link", "/api/admin/mercadolibre/link", { mode: "apply", stockFrom, links });
    if (!data) return;
    setMessage(`${data.linked} libro(s) vinculados.${stockFrom === "site" ? ` Stock enviado: ${data.sync?.pushed ?? 0} publicaciones.` : ""}`);
    await load(); await review();
  }
  async function runImport() {
    if (!report) return;
    const ids = report.importable.filter((item) => pickedImports.has(item.id)).map((item) => item.id);
    if (!ids.length) return;
    setBusy("import"); setError(""); setMessage(""); setSummary(null); setProgress({ done: 0, total: ids.length });
    const total: ImportSummary = { created: 0, skipped: [], review: [], incomplete: [], failed: 0 };
    for (let i = 0; i < ids.length; i += IMPORT_CHUNK) {
      const chunk = ids.slice(i, i + IMPORT_CHUNK);
      try {
        const data = await post("/api/admin/mercadolibre/catalog", { action: "import", itemIds: chunk });
        total.created += data.created.length; total.skipped.push(...data.skipped); total.review.push(...data.review); total.incomplete.push(...data.incomplete);
      } catch { total.failed += chunk.length; } // se puede volver a importar: nunca duplica
      setProgress({ done: Math.min(ids.length, i + IMPORT_CHUNK), total: ids.length });
    }
    setSummary(total); setProgress(null); setBusy("");
    await load(); await review();
  }
  async function setOverride(itemId: string, value: "excluir" | "incluir" | null) {
    if (await call(`override-${itemId}`, "/api/admin/mercadolibre/catalog", { action: "override", itemId, value })) await review();
  }
  async function deleteSiteOnly() {
    const data = await call("delete", "/api/admin/books/bulk-delete", { ids: [...pickedDeletes], confirm: deleteWord.trim().toUpperCase() });
    if (!data) return;
    setMessage(`Se borraron ${data.deleted.length} libro(s).${data.kept.length ? ` ${data.kept.length} se conservaron porque aparecen en pedidos.` : ""}`);
    await load(); await review();
  }
  async function syncNow() {
    const data = await call("sync", "/api/admin/mercadolibre/sync");
    if (!data) return;
    setMessage(`Sincronizado: ${data.orders.imported} venta(s) nuevas de ML, ${data.orders.cancelled} cancelada(s), ${data.stock.pushed} publicación(es) actualizadas${data.stock.failed ? `, ${data.stock.failed} con error` : ""}.`); await load();
  }
  async function testConnection() {
    const data = await call("test", "/api/admin/mercadolibre/test");
    if (data) setCheck(data);
  }
  async function savePricing(event: React.FormEvent) {
    event.preventDefault();
    const data = await call("pricing", "/api/admin/mercadolibre/settings", { pricing });
    if (data) { setMessage(pricing.enabled ? `Regla guardada: la tienda venderá ${pricing.discountPct}% abajo de ML. Usa «Traer precios de ML» para aplicarla ahora.` : "Regla de precio apagada: los precios de la tienda no se tocan."); await load(); }
  }
  async function syncPrices() {
    const data = await call("prices", "/api/admin/mercadolibre/catalog", { action: "prices" });
    if (data) { setMessage(`Precios de ML leídos en ${data.seen} libro(s); ${data.repriced} precio(s) de la tienda actualizados.`); await load(); }
  }
  async function bookOption(bookId: string, options: { noSync?: boolean; discountPct?: number | null | "general" }) {
    const data = await call(`book-${bookId}`, "/api/admin/mercadolibre/settings", { bookId, ...options });
    if (data) setStatus((current) => current && { ...current, linked: current.linked.map((book) => (book.id === bookId ? { ...book, noSync: data.book.noSync, priceRule: data.book.priceRule } : book)) });
  }
  async function disconnect() {
    if (!confirm("¿Desconectar Mercado Libre? Dejará de sincronizarse el stock hasta que vuelvas a conectar.")) return;
    if (await call("disconnect", "/api/admin/mercadolibre/disconnect")) { setMessage("Cuenta desconectada."); setReport(null); setCheck(null); await load(); }
  }

  const linkedRows = useMemo(() => {
    const query = filter.trim().toLowerCase();
    return (status?.linked || []).filter((book) => !query || book.title.toLowerCase().includes(query) || (book.itemId || "").toLowerCase().includes(query));
  }, [status, filter]);
  const pending = status ? status.linked.filter((book) => !book.noSync && book.syncedStock !== book.stock).length : 0;
  const disabled = Boolean(busy);

  return <div className="admin-ml">
    <div className="admin-heading"><div><p className="admin-eyebrow">CANALES DE VENTA</p><h1 className="editorial-serif">Mercado Libre</h1><p className="admin-muted">Una sola existencia para la tienda y Mercado Libre: lo que se vende en un lado baja en el otro.</p></div></div>
    {message && <p className="admin-notice" role="status">{message}</p>}{error && <p className="admin-error" role="alert">{error}</p>}
    {!status ? <p className="admin-muted">Cargando…</p> : !status.configured ? <section className="admin-panel"><h2>Falta configurar la aplicación</h2><p className="admin-muted">Crea una aplicación en el <a href="https://developers.mercadolibre.com.mx/devcenter" target="_blank" rel="noreferrer">DevCenter de Mercado Libre <ExternalLink size={12}/></a> y agrega <code>ML_APP_ID</code> y <code>ML_CLIENT_SECRET</code> a las variables de entorno de Vercel. En la app usa estos datos:</p><ul className="admin-muted"><li>URL de redirección: <code>{status.redirectUri}</code></li><li>URL de notificaciones: <code>{status.webhookUrl}</code> (tópico: orders_v2)</li><li>Permisos: lectura y escritura</li></ul></section>
    : !status.connected ? <section className="admin-panel"><h2>Conecta tu cuenta</h2><p className="admin-muted">Te llevaremos a Mercado Libre para que autorices el acceso con la cuenta de la tienda.</p><a className="admin-primary" href="/api/admin/mercadolibre/connect">Conectar Mercado Libre</a></section>
    : <div style={{ display: "grid", gap: 18 }}>
      <section className="admin-panel"><div className="admin-panel-title"><div><h2>Cuenta {status.nickname}</h2><p>{status.linked.length} de {status.totalBooks} libros vinculados{pending ? ` · ${pending} con cambios por enviar` : " · todo al día"}{status.lastOrderPollAt ? ` · última revisión de ventas: ${new Date(status.lastOrderPollAt).toLocaleString("es-MX")}` : ""}</p></div></div>
        <div className="admin-modal-actions" style={{ justifyContent: "flex-start", gap: 12, flexWrap: "wrap", padding: "16px 20px 0" }}>
          <button className="admin-primary" onClick={review} disabled={disabled}><Search size={15}/> {busy === "review" ? "Leyendo publicaciones…" : "Revisar catálogo"}</button>
          <button className="admin-secondary" onClick={syncNow} disabled={disabled}><RefreshCw size={15}/> {busy === "sync" ? "Sincronizando…" : "Sincronizar ahora"}</button>
          <button className="admin-secondary" onClick={testConnection} disabled={disabled}><PlugZap size={15}/> {busy === "test" ? "Probando…" : "Probar conexión"}</button>
          <button className="admin-secondary" onClick={disconnect} disabled={disabled}>Desconectar</button>
        </div>
        {check && <p className="admin-notice" role="status" style={{ margin: "14px 20px 0" }}>Conexión correcta con <b>{check.nickname}</b>: {check.active} publicaciones activas y {check.paused} pausadas.{check.active === 0 && check.paused > 0 ? " Todo está pausado: revisa si la tienda sigue en modo vacaciones en Mercado Libre." : ""}</p>}
        <p className="admin-muted" style={{ padding: "12px 20px 18px", margin: 0 }}>Las existencias se envían a ML con cada venta, cambio de stock o lote del escáner, y una vez al día se revisan las ventas de los últimos días. El precio de las publicaciones de ML nunca se modifica desde aquí. La revisión del catálogo puede tardar hasta un minuto con más de 1,000 publicaciones.</p>
      </section>

      <section className="admin-panel"><div className="admin-panel-title"><div><h2>Precio en la tienda</h2><p>Opcional: vender en la tienda con un porcentaje menos que en Mercado Libre. <b>Apagado hasta confirmar que la política de Mercado Libre lo permite.</b></p></div></div>
        <form className="admin-settings-form" onSubmit={savePricing}>
          <label className="admin-switch"><input type="checkbox" checked={pricing.enabled} onChange={(e) => setPricing({ ...pricing, enabled: e.target.checked })}/> Precio de la tienda = precio de ML menos un porcentaje</label>
          <label>Porcentaje menos que ML (0 a {MAX_ML_DISCOUNT_PCT})<input type="number" min={0} max={MAX_ML_DISCOUNT_PCT} step={0.5} value={pricing.discountPct} onChange={(e) => setPricing({ ...pricing, discountPct: Number(e.target.value) })}/></label>
          <p className="admin-muted">Se redondea al peso. Cada libro puede seguir esta regla, tener su propio porcentaje o precio manual (tabla de abajo). Si cambias el precio en la ficha de un libro, queda como manual.</p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}><button className="admin-primary" disabled={disabled}><Save size={15}/> {busy === "pricing" ? "Guardando…" : "Guardar regla"}</button><button type="button" className="admin-secondary" onClick={syncPrices} disabled={disabled || !status.linked.length}>{busy === "prices" ? "Leyendo precios…" : "Traer precios de ML"}</button></div>
        </form>
      </section>

      {progress && <section className="admin-panel" aria-live="polite"><h2>Importando {progress.done} de {progress.total}…</h2><div role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done} style={{ height: 8, background: "#eee8de", borderRadius: 4, overflow: "hidden" }}><div style={{ width: `${(progress.done / progress.total) * 100}%`, height: "100%", background: "#1d2e4b", transition: "width .3s" }}/></div><p className="admin-muted">No cierres esta pestaña. Si se interrumpe, vuelve a importar: nunca se duplican libros.</p></section>}
      {summary && <section className="admin-panel"><h2>Importación terminada</h2><p>{summary.created} libro(s) nuevos en la tienda.{summary.failed ? ` ${summary.failed} no se pudieron leer de ML (vuelve a intentarlo).` : ""}</p>
        {summary.incomplete.length > 0 && <details><summary>{summary.incomplete.length} sin autor, editorial o año (ML no los trae): complétalos en Catálogo</summary><p className="admin-muted">{summary.incomplete.map((b) => b.title).join("; ")}</p></details>}
        {summary.review.length > 0 && <details><summary>{summary.review.length} con palabras que la tienda no usa (ver la regla de contenido) en el título o la descripción: revisa la ficha</summary><p className="admin-muted">{summary.review.map((b) => b.title).join("; ")}</p></details>}
        {summary.skipped.length > 0 && <details><summary>{summary.skipped.length} no se importaron</summary><ul className="admin-muted">{summary.skipped.map((s) => <li key={s.itemId}>{s.title} ({s.itemId}): {s.reason}</li>)}</ul></details>}
      </section>}

      {report && <section className="admin-panel admin-table-panel">
        <div className="admin-panel-title"><div><h2>Catálogo de Mercado Libre</h2><p>{report.totalItems} publicaciones activas o pausadas en tu cuenta.</p></div></div>
        <div className="admin-tabs" role="tablist">
          {([["vincular", `Vincular (${report.proposals.filter((p) => !p.alreadyLinked).length})`], ["importar", `Importar (${report.importable.length})`], ["solo-ml", `Solo en ML (${report.excluded.length})`], ["solo-tienda", `No están en ML (${report.siteOnly.length})`]] as [Tab, string][]).map(([key, label]) => <button key={key} role="tab" aria-selected={tab === key} className={tab === key ? "active" : ""} onClick={() => setTab(key)}>{label}</button>)}
        </div>

        {tab === "vincular" && <>
          <p className="admin-muted" style={{ padding: "0 20px" }}>Publicaciones que coinciden con libros que ya están en la tienda. Revisa y confirma; las que coinciden solo por título merecen un vistazo.</p>
          {report.proposals.length ? <table className="admin-table"><thead><tr><th/><th>LIBRO DE LA TIENDA</th><th>PUBLICACIÓN EN ML</th><th>COINCIDE POR</th><th>STOCK TIENDA / ML</th></tr></thead><tbody>{report.proposals.map((p) => { const key = `${p.bookId}|${p.itemId}`; return <tr key={key}><td><input type="checkbox" aria-label={`Vincular ${p.bookTitle}`} disabled={p.alreadyLinked} checked={p.alreadyLinked || pickedLinks.has(key)} onChange={(e) => setPickedLinks((current) => toggle(current, key, e.target.checked))}/></td><td><b>{p.bookTitle}</b>{p.alreadyLinked && <small>ya vinculado</small>}</td><td>{p.permalink ? <a href={p.permalink} target="_blank" rel="noreferrer">{p.itemTitle}</a> : p.itemTitle}<small>{p.itemId} · {statusLabel(p.status)}</small></td><td>{p.matchedBy === "titulo" ? "título" : p.matchedBy.toUpperCase()}{p.matchedBy === "titulo" && <small>revisa que sea el mismo libro</small>}</td><td>{p.siteStock} / {p.mlStock}</td></tr>; })}</tbody></table> : <p className="admin-empty">No hay coincidencias con libros existentes.</p>}
          {report.proposals.some((p) => !p.alreadyLinked) && <>
            <fieldset style={{ border: 0, padding: "16px 20px" }}><legend className="admin-field-label">Al vincular, ¿qué stock manda?</legend><label style={{ display: "block" }}><input type="radio" checked={stockFrom === "ml"} onChange={() => setStockFrom("ml")}/> El de Mercado Libre (recomendado si ahí ya vendes): se copia a la tienda.</label><label style={{ display: "block" }}><input type="radio" checked={stockFrom === "site"} onChange={() => setStockFrom("site")}/> El de la tienda: se envía a Mercado Libre. Si la tienda tiene 0, la publicación se pausará.</label></fieldset>
            <div className="admin-modal-actions"><button className="admin-primary" onClick={applyLinks} disabled={!pickedLinks.size || disabled}>{busy === "link" ? "Vinculando…" : `Vincular ${pickedLinks.size} libro(s)`}</button></div>
          </>}
        </>}

        {tab === "importar" && <>
          <p className="admin-muted" style={{ padding: "0 20px" }}>Publicaciones nuevas (no usadas) que todavía no están en la tienda. Se crean con título, fotos, descripción, ISBN y existencias de ML; las categorías se asignan después en Catálogo. Si algo es solo para ML, márcalo.</p>
          {report.importable.length ? <>
            <div className="admin-toolbar" style={{ padding: "0 20px" }}><label className="admin-switch"><input type="checkbox" checked={pickedImports.size === report.importable.length} onChange={(e) => setPickedImports(e.target.checked ? new Set(report.importable.map((item) => item.id)) : new Set())}/> Seleccionar todas</label><span>{pickedImports.size} seleccionadas</span></div>
            <table className="admin-table"><thead><tr><th/><th>PUBLICACIÓN</th><th>PRECIO ML</th><th>STOCK</th><th/></tr></thead><tbody>{report.importable.map((item) => <tr key={item.id}><td><input type="checkbox" aria-label={`Importar ${item.title}`} checked={pickedImports.has(item.id)} onChange={(e) => setPickedImports((current) => toggle(current, item.id, e.target.checked))}/></td><td>{item.permalink ? <a href={item.permalink} target="_blank" rel="noreferrer">{item.title}</a> : item.title}<small>{item.id} · {statusLabel(item.status)}{item.override === "incluir" ? " · usado incluido" : ""}</small></td><td>{money(item.price)}</td><td>{item.stock}</td><td className="admin-actions"><button onClick={() => setOverride(item.id, "excluir")} disabled={disabled}>Solo ML</button></td></tr>)}</tbody></table>
            <div className="admin-modal-actions"><button className="admin-primary" onClick={runImport} disabled={!pickedImports.size || disabled}>{busy === "import" ? "Importando…" : `Importar ${pickedImports.size} libro(s)`}</button></div>
          </> : <p className="admin-empty">No hay publicaciones por importar: todo está vinculado o es solo de ML.</p>}
        </>}

        {tab === "solo-ml" && <>
          <p className="admin-muted" style={{ padding: "0 20px" }}>No se importan ni se vinculan: los libros usados (automático) y los que marcaste como solo ML. Su venta y existencias siguen solo en Mercado Libre.</p>
          {report.excluded.length ? <table className="admin-table"><thead><tr><th>PUBLICACIÓN</th><th>MOTIVO</th><th>STOCK</th><th/></tr></thead><tbody>{report.excluded.map((item) => <tr key={item.id}><td>{item.permalink ? <a href={item.permalink} target="_blank" rel="noreferrer">{item.title}</a> : item.title}<small>{item.id}</small></td><td>{item.override === "excluir" ? "Marcada solo ML" : "Usado"}</td><td>{item.stock}</td><td className="admin-actions">{item.override === "excluir" ? <button onClick={() => setOverride(item.id, null)} disabled={disabled}>Quitar marca</button> : <button onClick={() => setOverride(item.id, "incluir")} disabled={disabled}>Vender también en la tienda</button>}</td></tr>)}</tbody></table> : <p className="admin-empty">Ninguna publicación está marcada como solo ML.</p>}
        </>}

        {tab === "solo-tienda" && <>
          <p className="admin-muted" style={{ padding: "0 20px" }}>Libros de la tienda sin publicación activa en ML. Pueden ser exclusivos de la tienda o <b>productos de prueba</b>: selecciona los que quieras borrar. Los que aparecen en pedidos no se borran.</p>
          {report.siteOnly.length ? <>
            <table className="admin-table"><thead><tr><th/><th>LIBRO</th><th>STOCK</th></tr></thead><tbody>{report.siteOnly.map((book) => <tr key={book.id}><td><input type="checkbox" aria-label={`Borrar ${book.title}`} checked={pickedDeletes.has(book.id)} onChange={(e) => setPickedDeletes((current) => toggle(current, book.id, e.target.checked))}/></td><td><b>{book.title}</b></td><td>{book.stock}</td></tr>)}</tbody></table>
            {pickedDeletes.size > 0 && <div className="admin-settings-form"><label>Para borrar {pickedDeletes.size} libro(s), escribe BORRAR<input value={deleteWord} onChange={(e) => setDeleteWord(e.target.value)} autoComplete="off"/></label><button className="admin-primary" onClick={deleteSiteOnly} disabled={disabled || deleteWord.trim().toUpperCase() !== "BORRAR"}>{busy === "delete" ? "Borrando…" : `Borrar ${pickedDeletes.size} libro(s)`}</button></div>}
          </> : <p className="admin-empty">Todos los libros de la tienda están en Mercado Libre.</p>}
        </>}
      </section>}

      {status.linked.length > 0 && <section className="admin-panel admin-table-panel"><div className="admin-panel-title"><div><h2>Libros vinculados</h2><p>Existencias y precio de cada libro frente a su publicación.</p></div></div>
        <div className="admin-toolbar" style={{ padding: "0 20px" }}><label className="admin-search"><Search size={17}/><input placeholder="Buscar por título o MLM…" value={filter} onChange={(e) => { setFilter(e.target.value); setShown(PAGE); }}/></label><span>{linkedRows.length} libros</span></div>
        <table className="admin-table"><thead><tr><th>LIBRO</th><th>STOCK TIENDA</th><th>ENVIADO A ML</th><th>PRECIO TIENDA / ML</th><th>REGLA DE PRECIO</th><th>SINCRONIZA</th></tr></thead><tbody>{linkedRows.slice(0, shown).map((book) => {
          const value = book.priceRule === undefined ? "general" : book.priceRule === null ? "manual" : String(book.priceRule);
          const options = ["general", "manual", "0", "5", "10", "15", "20", ...(value !== "general" && value !== "manual" && !["0", "5", "10", "15", "20"].includes(value) ? [value] : [])];
          return <tr key={book.id}><td><b>{book.title}</b><small>{book.itemId}</small></td><td>{book.stock}</td><td>{book.noSync ? "no se sincroniza" : book.syncedStock === undefined ? "pendiente" : book.syncedStock === book.stock ? "al día" : `${book.syncedStock} (por actualizar)`}</td><td>{money(book.price)} / {money(book.mlPrice)}</td>
            <td><select aria-label={`Regla de precio de ${book.title}`} value={value} disabled={busy === `book-${book.id}`} title={describeBookRule(status.pricing, book.priceRule)} onChange={(e) => bookOption(book.id, { discountPct: e.target.value === "general" ? "general" : e.target.value === "manual" ? null : Number(e.target.value) })}>{options.map((option) => <option key={option} value={option}>{option === "general" ? "General" : option === "manual" ? "Manual" : option === "0" ? "Igual que ML" : `−${option}%`}</option>)}</select></td>
            <td><input type="checkbox" aria-label={`Sincronizar existencias de ${book.title}`} checked={!book.noSync} disabled={busy === `book-${book.id}`} onChange={(e) => bookOption(book.id, { noSync: !e.target.checked })}/></td></tr>;
        })}</tbody></table>
        {linkedRows.length > shown && <div className="admin-modal-actions"><button className="admin-secondary" onClick={() => setShown(shown + PAGE)}>Mostrar más ({linkedRows.length - shown})</button></div>}
      </section>}
    </div>}
  </div>;
}
