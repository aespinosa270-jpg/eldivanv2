"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, CircleAlert, CircleDot, Mail, RefreshCw } from "lucide-react";

type Check = { name: string; set: boolean; required: boolean };
type Integration = { id: string; label: string; ok: boolean; mode?: string; checks: Check[]; notes: string[] };
type Event = { id: string; at: string; source: string; level: "info" | "warn" | "error"; message: string; ref?: string };
type GoLive = { id: string; label: string; level: "listo" | "falta" | "revisar"; detail: string };
type Data = { integrations: Integration[]; goLive?: GoLive[]; events: Event[]; eventsError?: string };

const levelColor = { info: "#2c6a43", warn: "#875610", error: "#a12c2c" } as const;
const sources = ["todas", "pagos", "correo", "facturas", "envios", "mercadolibre", "inventario", "catalogo", "cron"];
const when = (iso: string) => new Intl.DateTimeFormat("es-MX", { dateStyle: "short", timeStyle: "medium", timeZone: "America/Mexico_City" }).format(new Date(iso));

export default function AdminDiagnostics() {
  const [data, setData] = useState<Data | null>(null);
  const [filter, setFilter] = useState("todas");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setBusy("load");
    try {
      const response = await fetch("/api/admin/diagnostics", { cache: "no-store" });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "No se pudo cargar el diagnóstico.");
      setData(json);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "No se pudo cargar el diagnóstico."); }
    finally { setBusy(""); }
  }, []);
  useEffect(() => {
    let live = true;
    fetch("/api/admin/diagnostics", { cache: "no-store" }).then((r) => r.json()).then((json) => { if (live) setData(json); }).catch(() => {});
    return () => { live = false; };
  }, []);

  async function testEmail() {
    setBusy("mail"); setMessage(""); setError("");
    try {
      const response = await fetch("/api/admin/diagnostics", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "test-email" }) });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "No se pudo enviar.");
      setMessage(json.message);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "No se pudo enviar."); }
    finally { setBusy(""); await load(); }
  }

  const events = (data?.events || []).filter((event) => filter === "todas" || event.source === filter);

  return <>
    <div className="admin-heading"><div><p className="admin-eyebrow">SALUD DE LA TIENDA</p><h1 className="editorial-serif">Diagnóstico</h1><p className="admin-muted">Qué integraciones están configuradas y qué ha pasado con pagos, correos, facturas y envíos.</p></div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button className="admin-secondary" onClick={load} disabled={busy !== ""}><RefreshCw size={14} /> Actualizar</button>
        <button className="admin-primary" onClick={testEmail} disabled={busy !== ""}><Mail size={14} /> {busy === "mail" ? "Enviando…" : "Enviar correo de prueba"}</button>
      </div>
    </div>
    {message && <div className="admin-notice" role="status"><CheckCircle2 size={16} />{message}</div>}
    {error && <p className="admin-error" role="alert">{error}</p>}

    {data?.goLive && (() => {
      const blocking = data.goLive.filter((item) => item.level === "falta").length;
      const ready = data.goLive.filter((item) => item.level === "listo").length;
      return <section className="admin-panel" style={{ padding: 18, marginBottom: 20 }} aria-labelledby="lista-vender">
        <div className="admin-panel-title" style={{ padding: 0, border: 0 }}><div>
          <h2 id="lista-vender">¿Lista para vender?</h2>
          <p>{blocking ? `Faltan ${blocking} punto(s) indispensables antes de abrir la tienda.` : "Todo lo indispensable está listo."} {ready} de {data.goLive.length} completos.</p>
        </div></div>
        <ul style={{ listStyle: "none", padding: 0, margin: "12px 0 0", display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))" }}>
          {[...data.goLive].sort((a, b) => ["falta", "revisar", "listo"].indexOf(a.level) - ["falta", "revisar", "listo"].indexOf(b.level)).map((item) => <li key={item.id} style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 13 }}>
            {item.level === "listo" ? <CheckCircle2 size={16} color={levelColor.info} aria-label="Listo" style={{ flexShrink: 0, marginTop: 2 }} /> : item.level === "falta" ? <CircleAlert size={16} color={levelColor.error} aria-label="Falta" style={{ flexShrink: 0, marginTop: 2 }} /> : <CircleDot size={16} color={levelColor.warn} aria-label="Revisar" style={{ flexShrink: 0, marginTop: 2 }} />}
            <span><b>{item.label}</b>{item.level !== "listo" && <span className="admin-muted" style={{ display: "block", fontSize: 12 }}>{item.detail}</span>}</span>
          </li>)}
        </ul>
      </section>;
    })()}

    <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))", marginBottom: 20 }}>
      {(data?.integrations || []).map((item) => <section key={item.id} className="admin-panel" style={{ padding: 16 }}>
        <h2 style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, margin: 0 }}>
          {item.ok ? <CheckCircle2 size={16} color={levelColor.info} /> : <CircleAlert size={16} color={levelColor.error} />}{item.label}
          {item.mode && <small style={{ marginLeft: "auto", fontSize: 10, padding: "2px 6px", borderRadius: 4, background: item.mode === "producción" ? "#e5f0e7" : "#f6ead3" }}>{item.mode}</small>}
        </h2>
        <ul style={{ listStyle: "none", padding: 0, margin: "10px 0 0", fontSize: 12, display: "grid", gap: 3 }}>
          {item.checks.map((check) => <li key={check.name} style={{ color: check.set ? "#2c6a43" : check.required ? "#a12c2c" : "#7b8491" }}>
            {check.set ? "✓" : "✗"} <code>{check.name}</code>{!check.set && !check.required ? " (opcional)" : ""}
          </li>)}
        </ul>
        {item.notes.map((note) => <p key={note} className="admin-muted" style={{ fontSize: 11, marginTop: 8, overflowWrap: "anywhere" }}>{note}</p>)}
      </section>)}
    </div>

    <section className="admin-panel">
      <div className="admin-panel-title"><div><h2>Bitácora de integraciones</h2><p>Últimos 150 eventos. Si un pago no envió correo, aquí aparece el motivo.</p></div>
        <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filtrar por origen">{sources.map((s) => <option key={s} value={s}>{s}</option>)}</select>
      </div>
      {data?.eventsError && <p className="admin-error" style={{ padding: 16 }}>{data.eventsError}</p>}
      {events.length === 0 ? <p className="admin-muted" style={{ padding: 20 }}>Sin eventos todavía. Haz una compra de prueba o envía un correo de prueba.</p> :
        <div style={{ overflowX: "auto" }}><table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
          <thead><tr style={{ textAlign: "left", color: "#7b8491" }}><th style={{ padding: "8px 16px" }}>Fecha</th><th>Origen</th><th>Referencia</th><th>Detalle</th></tr></thead>
          <tbody>{events.map((event) => <tr key={event.id} style={{ borderTop: "1px solid #f0ece6", verticalAlign: "top" }}>
            <td style={{ padding: "8px 16px", whiteSpace: "nowrap" }}>{when(event.at)}</td>
            <td style={{ padding: 8, color: levelColor[event.level], fontWeight: 600 }}>{event.source}</td>
            <td style={{ padding: 8, whiteSpace: "nowrap" }}>{event.ref || "—"}</td>
            <td style={{ padding: "8px 16px 8px 8px", color: event.level === "info" ? undefined : levelColor[event.level] }}>{event.message}</td>
          </tr>)}</tbody>
        </table></div>}
    </section>
  </>;
}
