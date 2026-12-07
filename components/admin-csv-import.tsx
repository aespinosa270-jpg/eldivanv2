"use client";

import { useState } from "react";
import { FileSpreadsheet, Upload } from "lucide-react";

type PreviewRow = { line: number; action: "crear" | "actualizar" | "omitir"; title: string; bookTitle?: string; errors: string[]; warnings: string[] };
type Preview = { columns: string[]; total: number; create: number; update: number; skip: number; rows: PreviewRow[] };
type Progress = { done: number; total: number; created: number; updated: number; skipped: { line: number; reason: string }[]; imageWarnings: { line: number; reason: string }[]; finished: boolean };

const COLUMN_LABEL: Record<string, string> = { title: "título", author: "autor", publisher: "editorial", price: "precio", stock: "existencias", isbn: "ISBN", category: "categoría", imageUrl: "imagen", mexicanAuthor: "autor mexicano", description: "descripción", year: "año", pages: "páginas", language: "idioma" };
const ACTION_LABEL = { crear: "Nuevo", actualizar: "Actualiza", omitir: "Se omite" } as const;
const ACTION_PILL = { crear: "green", actualizar: "amber", omitir: "gray" } as const;

/** Lee el archivo como UTF-8 y, si trae caracteres inválidos (CSV de Excel «normal»), como Windows-1252. */
async function readText(file: File) {
  const bytes = await file.arrayBuffer();
  const utf8 = new TextDecoder("utf-8").decode(bytes);
  return utf8.includes("�") ? new TextDecoder("windows-1252").decode(bytes) : utf8;
}

/** Importar inventario desde CSV: vista previa por línea y aplicación en tandas. Nunca borra libros. */
export default function AdminCsvImport() {
  const [csv, setCsv] = useState(""); const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null); const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false); const [showAll, setShowAll] = useState(false);

  async function call(body: object) {
    const response = await fetch("/api/admin/books/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "No se pudo leer el archivo.");
    return result;
  }

  async function choose(file: File | undefined) {
    setError(""); setPreview(null); setProgress(null);
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) { setError("El archivo pesa más de 3 MB. Divídelo en partes."); return; }
    setBusy(true);
    try { const text = await readText(file); setCsv(text); setFileName(file.name); setPreview(await call({ csv: text, mode: "preview" })); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "No se pudo leer el archivo."); }
    finally { setBusy(false); }
  }

  async function apply() {
    if (!preview) return;
    setBusy(true); setError("");
    const state: Progress = { done: 0, total: preview.total, created: 0, updated: 0, skipped: [], imageWarnings: [], finished: false };
    setProgress({ ...state });
    try {
      let from: number | null = 0;
      while (from !== null) {
        const result: { created: number; updated: number; skipped: Progress["skipped"]; imageWarnings: Progress["imageWarnings"]; next: number | null; total: number } = await call({ csv, mode: "apply", from });
        state.created += result.created; state.updated += result.updated; state.skipped.push(...result.skipped); state.imageWarnings.push(...result.imageWarnings);
        state.done = result.next ?? result.total; from = result.next;
        setProgress({ ...state });
      }
      state.finished = true; setProgress({ ...state });
    } catch (cause) {
      setError(`${cause instanceof Error ? cause.message : "Se interrumpió la importación."} Puedes volver a aplicar el mismo archivo: lo ya importado se actualiza, no se duplica.`);
    } finally { setBusy(false); }
  }

  const problems = preview?.rows.filter((row) => row.errors.length || row.warnings.length) || [];
  const listed = showAll ? preview?.rows || [] : problems.slice(0, 50);

  return (
    <details className="admin-panel" style={{ marginBottom: 18, padding: "18px 20px" }}>
      <summary style={{ cursor: "pointer", display: "flex", alignItems: "center", gap: 10, fontWeight: 600 }}><FileSpreadsheet size={18} aria-hidden="true" /> Importar inventario desde CSV o Excel</summary>
      <div style={{ display: "grid", gap: 14, marginTop: 14 }}>
        <p className="admin-muted">
          En Excel: <b>Archivo → Guardar como → CSV UTF-8</b>. Columnas: <code>titulo, autor, editorial, precio, existencias, isbn, categoria, imagen, autor_mexicano</code> (y opcionales <code>descripcion, anio, paginas, idioma</code>).
          Los libros se reconocen por ISBN o por título y autor: si ya existen se actualizan solo las columnas con dato; si no, se crean. <b>No se borra ningún libro.</b>{" "}
          <a href="/plantilla-inventario.csv" download>Descargar plantilla</a>.
        </p>
        <label className="admin-secondary" style={{ justifySelf: "start", display: "inline-flex", alignItems: "center", gap: 8, cursor: busy ? "wait" : "pointer" }}>
          <Upload size={16} aria-hidden="true" /> {fileName ? "Elegir otro archivo" : "Elegir archivo CSV"}
          <input type="file" accept=".csv,.txt,text/csv" disabled={busy} onChange={(event) => { void choose(event.target.files?.[0]); event.target.value = ""; }} className="sr-only" />
        </label>
        {busy && !progress && <p className="admin-muted" role="status">Revisando el archivo…</p>}
        {error && <p className="admin-error" role="alert">{error}</p>}

        {preview && !progress?.finished && (
          <>
            <div className="admin-stat-grid">
              <div className="admin-stat"><span className="admin-stat-label">Archivo</span><b style={{ fontSize: 16, wordBreak: "break-all" }}>{fileName}</b><small>{preview.total} filas · columnas: {preview.columns.map((column) => COLUMN_LABEL[column] || column).join(", ")}</small></div>
              <div className="admin-stat"><span className="admin-stat-label">Libros nuevos</span><b>{preview.create}</b></div>
              <div className="admin-stat"><span className="admin-stat-label">Se actualizan</span><b>{preview.update}</b></div>
              <div className="admin-stat"><span className="admin-stat-label">Se omiten</span><b>{preview.skip}</b><small>por errores</small></div>
            </div>
            {listed.length > 0 && (
              <div className="admin-table-panel">
                <table className="admin-table">
                  <thead><tr><th>LÍNEA</th><th>LIBRO</th><th>QUÉ PASA</th><th>AVISOS</th></tr></thead>
                  <tbody>{listed.map((row) => (
                    <tr key={row.line}>
                      <td>{row.line}</td>
                      <td><b>{row.title || "—"}</b>{row.action === "actualizar" && row.bookTitle && row.bookTitle !== row.title && <small>actualiza «{row.bookTitle}»</small>}</td>
                      <td><span className={`admin-pill ${ACTION_PILL[row.action]}`}><i /> {ACTION_LABEL[row.action]}</span></td>
                      <td>{[...row.errors, ...row.warnings].map((message) => <small key={message} style={{ display: "block" }}>{message}</small>)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
            <div className="admin-modal-actions" style={{ justifyContent: "flex-start" }}>
              <button className="admin-secondary" type="button" onClick={() => setShowAll(!showAll)}>{showAll ? "Ver solo filas con avisos" : `Ver las ${preview.total} filas`}</button>
              <button className="admin-primary" type="button" disabled={busy || preview.create + preview.update === 0} onClick={apply}>
                {busy && progress ? `Importando ${progress.done} de ${progress.total}…` : `Aplicar: ${preview.create} nuevos y ${preview.update} actualizados`}
              </button>
            </div>
            {busy && progress && <progress value={progress.done} max={progress.total} style={{ width: "100%" }} aria-label="Avance de la importación" />}
          </>
        )}

        {progress?.finished && (
          <div role="status" style={{ display: "grid", gap: 8 }}>
            <p><b>Importación terminada:</b> {progress.created} libros nuevos y {progress.updated} actualizados{progress.skipped.length ? `; ${progress.skipped.length} filas omitidas` : ""}.</p>
            {progress.imageWarnings.length > 0 && <details><summary>{progress.imageWarnings.length} portadas no se pudieron copiar (súbelas desde el editor)</summary><ul>{progress.imageWarnings.map((item) => <li key={item.line}>Línea {item.line}: {item.reason}</li>)}</ul></details>}
            {progress.skipped.length > 0 && <details><summary>Filas omitidas</summary><ul>{progress.skipped.map((item) => <li key={item.line}>Línea {item.line}: {item.reason}</li>)}</ul></details>}
            <div><button className="admin-primary" type="button" onClick={() => window.location.reload()}>Ver el catálogo actualizado</button></div>
          </div>
        )}
      </div>
    </details>
  );
}
