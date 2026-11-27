"use client";

import { useEffect, useState } from "react";
import { ExternalLink, RefreshCw } from "lucide-react";

type Status = {
  configured: boolean; connected: boolean; nickname?: string; connectedAt?: string; lastOrderPollAt?: string; redirectUri: string; webhookUrl: string; syncPrice: boolean; totalBooks: number;
  linked: { id: string; title: string; itemId?: string; stock: number; syncedStock?: number; syncedAt?: string }[];
};
type Proposal = { bookId: string; bookTitle: string; itemId: string; itemTitle: string; matchedBy: string; mlStock: number; siteStock: number; mlPrice: number; sitePrice: number; permalink?: string; alreadyLinked: boolean; status: string };
type Report = { proposals: Proposal[]; unmatchedItems: { id: string; title: string; stock: number }[]; unmatchedBooks: { id: string; title: string }[]; totalItems: number };
const flags: Record<string, string> = { conectado: "Cuenta de Mercado Libre conectada.", error: "No se pudo conectar con Mercado Libre. Revisa las claves y la URL de redirección.", "sin-configurar": "Faltan ML_APP_ID y ML_CLIENT_SECRET en las variables de entorno." };

export default function AdminMercadoLibre({ flag }: { flag?: string }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [stockFrom, setStockFrom] = useState<"ml" | "site">("ml");
  const [busy, setBusy] = useState(""); const [message, setMessage] = useState(flag ? flags[flag] || "" : ""); const [error, setError] = useState("");

  async function load() {
    const response = await fetch("/api/admin/mercadolibre/status", { cache: "no-store" });
    if (response.ok) setStatus(await response.json());
  }
  useEffect(() => {
    let live = true;
    fetch("/api/admin/mercadolibre/status", { cache: "no-store" }).then((response) => (response.ok ? response.json() : null)).then((data) => { if (live && data) setStatus(data); }).catch(() => {});
    return () => { live = false; };
  }, []);

  async function call(kind: string, url: string, body?: unknown) {
    setBusy(kind); setError(""); setMessage("");
    try {
      const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo completar la acción.");
      return data;
    } catch (cause) { setError(cause instanceof Error ? cause.message : "No se pudo completar la acción."); return null; }
    finally { setBusy(""); }
  }

  async function preview() {
    const data = await call("preview", "/api/admin/mercadolibre/link", { mode: "preview" });
    if (!data) return;
    setReport(data); setPicked(new Set((data.proposals as Proposal[]).filter((p) => !p.alreadyLinked).map((p) => `${p.bookId}|${p.itemId}`)));
  }
  async function apply() {
    if (!report) return;
    const links = report.proposals.filter((p) => picked.has(`${p.bookId}|${p.itemId}`)).map((p) => ({ bookId: p.bookId, itemId: p.itemId }));
    const data = await call("apply", "/api/admin/mercadolibre/link", { mode: "apply", stockFrom, links });
    if (!data) return;
    setMessage(`${data.linked} libro(s) vinculados.${stockFrom === "site" ? ` Stock enviado: ${data.sync?.pushed ?? 0} publicaciones.` : ""}`); setReport(null); await load();
  }
  async function syncNow() {
    const data = await call("sync", "/api/admin/mercadolibre/sync");
    if (!data) return;
    setMessage(`Sincronizado: ${data.orders.imported} venta(s) nuevas de ML, ${data.orders.cancelled} cancelada(s), ${data.stock.pushed} publicación(es) actualizadas${data.stock.failed ? `, ${data.stock.failed} con error` : ""}.`); await load();
  }
  async function disconnect() {
    if (!confirm("¿Desconectar Mercado Libre? Dejará de sincronizarse el stock hasta que vuelvas a conectar.")) return;
    if (await call("disconnect", "/api/admin/mercadolibre/disconnect")) { setMessage("Cuenta desconectada."); setReport(null); await load(); }
  }

  const pending = status ? status.linked.filter((book) => book.syncedStock !== book.stock).length : 0;
  return <>
    <div className="admin-heading"><div><p className="admin-eyebrow">CANALES DE VENTA</p><h1 className="editorial-serif">Mercado Libre</h1><p className="admin-muted">Una sola existencia para la tienda y Mercado Libre: lo que se vende en un lado baja en el otro.</p></div></div>
    {message && <p className="admin-notice" role="status">{message}</p>}{error && <p className="admin-error" role="alert">{error}</p>}
    {!status ? <p className="admin-muted">Cargando…</p> : !status.configured ? <section className="admin-panel"><h2>Falta configurar la aplicación</h2><p className="admin-muted">Crea una aplicación en el <a href="https://developers.mercadolibre.com.mx/devcenter" target="_blank" rel="noreferrer">DevCenter de Mercado Libre <ExternalLink size={12}/></a> y agrega <code>ML_APP_ID</code> y <code>ML_CLIENT_SECRET</code> a las variables de entorno. En la app usa estos datos:</p><ul className="admin-muted"><li>URL de redirección: <code>{status.redirectUri}</code></li><li>URL de notificaciones: <code>{status.webhookUrl}</code> (tópico: orders_v2)</li><li>Permisos: lectura y escritura</li></ul></section>
    : !status.connected ? <section className="admin-panel"><h2>Conecta tu cuenta</h2><p className="admin-muted">Te llevaremos a Mercado Libre para que autorices el acceso con la cuenta de la tienda.</p><a className="admin-primary" href="/api/admin/mercadolibre/connect">Conectar Mercado Libre</a></section>
    : <>
      <section className="admin-panel"><div className="admin-panel-title"><div><h2>Cuenta {status.nickname}</h2><p>{status.linked.length} de {status.totalBooks} libros vinculados{pending ? ` · ${pending} con cambios por enviar` : " · todo al día"}{status.lastOrderPollAt ? ` · última revisión de ventas: ${new Date(status.lastOrderPollAt).toLocaleString("es-MX")}` : ""}</p></div></div>
        <div className="admin-modal-actions" style={{ justifyContent: "flex-start", gap: 12 }}><button className="admin-primary" onClick={syncNow} disabled={!!busy}><RefreshCw size={15}/> {busy === "sync" ? "Sincronizando…" : "Sincronizar ahora"}</button><button className="admin-secondary" onClick={preview} disabled={!!busy}>{busy === "preview" ? "Buscando…" : "Buscar coincidencias"}</button><button className="admin-secondary" onClick={disconnect} disabled={!!busy}>Desconectar</button></div>
        <p className="admin-muted">Precio: {status.syncPrice ? "se sincroniza con el sitio" : "no se toca (solo stock)"}. La sincronización corre sola con cada venta y una vez al día.</p>
      </section>
      {report && <section className="admin-panel admin-table-panel"><div className="admin-panel-title"><div><h2>Coincidencias encontradas</h2><p>{report.proposals.length} de {report.totalItems} publicaciones coinciden con tu catálogo. Revisa y confirma.</p></div></div>
        <table className="admin-table"><thead><tr><th/><th>LIBRO DEL SITIO</th><th>PUBLICACIÓN EN ML</th><th>COINCIDE POR</th><th>STOCK SITIO / ML</th></tr></thead><tbody>{report.proposals.map((p) => { const key = `${p.bookId}|${p.itemId}`; return <tr key={key}><td><input type="checkbox" aria-label={`Vincular ${p.bookTitle}`} checked={picked.has(key)} onChange={(e) => setPicked((current) => { const next = new Set(current); if (e.target.checked) next.add(key); else next.delete(key); return next; })}/></td><td><b>{p.bookTitle}</b>{p.alreadyLinked && <small>ya vinculado</small>}</td><td>{p.permalink ? <a href={p.permalink} target="_blank" rel="noreferrer">{p.itemTitle}</a> : p.itemTitle}<small>{p.itemId} · {p.status}</small></td><td>{p.matchedBy}{p.matchedBy === "titulo" && <small>revisa que sea el mismo libro</small>}</td><td>{p.siteStock} / {p.mlStock}</td></tr>; })}</tbody></table>
        {!report.proposals.length && <p className="admin-empty">No hay coincidencias. Captura el ISBN en las fichas del catálogo y vuelve a buscar.</p>}
        <fieldset style={{ border: 0, padding: "16px 20px" }}><legend className="admin-field-label">Al vincular, ¿qué stock manda?</legend><label style={{ display: "block" }}><input type="radio" checked={stockFrom === "ml"} onChange={() => setStockFrom("ml")}/> El de Mercado Libre (recomendado si ahí ya vendes): se copia al sitio.</label><label style={{ display: "block" }}><input type="radio" checked={stockFrom === "site"} onChange={() => setStockFrom("site")}/> El del sitio: se envía a Mercado Libre. Si el sitio tiene 0, la publicación se pausará.</label></fieldset>
        <div className="admin-modal-actions"><button className="admin-secondary" onClick={() => setReport(null)}>Cancelar</button><button className="admin-primary" onClick={apply} disabled={!picked.size || !!busy}>{busy === "apply" ? "Vinculando…" : `Vincular ${picked.size} libro(s)`}</button></div>
        {(report.unmatchedItems.length > 0 || report.unmatchedBooks.length > 0) && <details style={{ padding: "0 20px 16px" }}><summary>Sin coincidencia: {report.unmatchedItems.length} publicaciones de ML · {report.unmatchedBooks.length} libros del sitio</summary><p className="admin-muted">Publicaciones de ML sin libro: {report.unmatchedItems.map((i) => `${i.title} (${i.id})`).join("; ") || "ninguna"}.</p><p className="admin-muted">Libros del sitio sin publicación: {report.unmatchedBooks.map((b) => b.title).join("; ") || "ninguno"}. Puedes vincularlos a mano pegando el ID MLM… en su ficha.</p></details>}
      </section>}
      {status.linked.length > 0 && <section className="admin-panel admin-table-panel"><div className="admin-panel-title"><div><h2>Libros vinculados</h2></div></div><table className="admin-table"><thead><tr><th>LIBRO</th><th>PUBLICACIÓN</th><th>STOCK SITIO</th><th>ENVIADO A ML</th></tr></thead><tbody>{status.linked.map((book) => <tr key={book.id}><td><b>{book.title}</b></td><td>{book.itemId}</td><td>{book.stock}</td><td>{book.syncedStock === undefined ? "pendiente" : book.syncedStock === book.stock ? "al día" : `${book.syncedStock} (por actualizar)`}</td></tr>)}</tbody></table></section>}
    </>}
  </>;
}
