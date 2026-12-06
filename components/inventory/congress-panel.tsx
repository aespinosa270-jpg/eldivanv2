"use client";

import { useState } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { formatDate, formatMXN } from "@/lib/format";
import type { Congress, CongressDetail, CongressSummary } from "@/lib/inventory";

const fieldClass = "mt-1 min-h-12 w-full rounded-control border border-line-strong/50 bg-white px-3 text-base text-ink";
const dates = (congress: Congress) => [congress.startsOn, congress.endsOn].filter(Boolean).map((value) => formatDate(value!)).join(" – ");

/** Alta, detalle, cierre y reapertura de congresos. */
export default function CongressPanel({ congresses, onChanged, onCreated, onSessionExpired }: {
  congresses: CongressSummary[]; onChanged: () => Promise<void>; onCreated: (congress: Congress) => void; onSessionExpired: () => void;
}) {
  const [creating, setCreating] = useState(congresses.length === 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [detail, setDetail] = useState<CongressDetail | null>(null);
  const [confirmClose, setConfirmClose] = useState<string | null>(null);

  async function call(body: Record<string, unknown>) {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/admin/inventory/congresses", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (response.status === 401) { onSessionExpired(); return null; }
      const data = await response.json().catch(() => ({}));
      if (!response.ok) { setError(data.error || "No se pudo guardar."); return null; }
      return data.congress as Congress;
    } catch { setError("Sin conexión. Intenta cuando vuelva la señal."); return null; }
    finally { setBusy(false); }
  }

  async function create(form: HTMLFormElement) {
    const values = new FormData(form);
    const congress = await call({ action: "create", name: values.get("name"), startsOn: values.get("startsOn") || undefined, endsOn: values.get("endsOn") || undefined, note: values.get("note") || undefined });
    if (!congress) return;
    form.reset(); setCreating(false);
    await onChanged();
    onCreated(congress);
  }

  async function toggle(id: string) {
    if (openId === id) { setOpenId(null); return; }
    setOpenId(id); setDetail(null);
    try {
      const response = await fetch(`/api/admin/inventory/congresses?id=${encodeURIComponent(id)}`, { cache: "no-store" });
      if (response.status === 401) { onSessionExpired(); return; }
      const data = await response.json();
      if (response.ok) setDetail(data.congress); else setError(data.error || "No se pudo cargar el detalle.");
    } catch { setError("Sin conexión. Intenta cuando vuelva la señal."); }
  }

  async function setStatus(id: string, action: "close" | "reopen") {
    const congress = await call({ action, id });
    setConfirmClose(null);
    if (!congress) return;
    await onChanged();
    if (openId === id) { setOpenId(null); setDetail(null); }
  }

  return (
    <div className="grid gap-5">
      {error && <p role="alert" className="rounded-control bg-danger-soft p-3 text-sm text-danger">{error}</p>}

      {creating ? (
        <form onSubmit={(event) => { event.preventDefault(); void create(event.currentTarget); }} className="grid gap-4 rounded-card border border-line bg-surface p-5 shadow-card">
          <h2 className="font-sans text-lg font-bold text-ink">Nuevo congreso</h2>
          <label className="text-sm font-medium text-ink">Nombre<input name="name" required minLength={3} maxLength={120} className={fieldClass} placeholder="Ej. Congreso Nacional de Psicoanálisis 2027" /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm font-medium text-ink">Inicia<input name="startsOn" type="date" className={fieldClass} /></label>
            <label className="text-sm font-medium text-ink">Termina<input name="endsOn" type="date" className={fieldClass} /></label>
          </div>
          <label className="text-sm font-medium text-ink">Nota (opcional)<input name="note" maxLength={300} className={fieldClass} placeholder="Sede, responsable…" /></label>
          <div className="flex gap-3">
            <button disabled={busy} className="min-h-12 flex-1 rounded-control bg-ink px-4 font-semibold text-on-ink disabled:opacity-60">{busy ? "Guardando…" : "Crear congreso"}</button>
            {congresses.length > 0 && <button type="button" onClick={() => setCreating(false)} className="min-h-12 rounded-control border border-line-strong/50 px-4 font-semibold text-ink">Cancelar</button>}
          </div>
        </form>
      ) : (
        <button type="button" onClick={() => setCreating(true)} className="flex min-h-12 items-center justify-center gap-2 rounded-control border border-dashed border-line-strong/70 bg-surface font-semibold text-ink"><Plus size={18} aria-hidden="true" /> Nuevo congreso</button>
      )}

      <ul className="grid gap-3">
        {congresses.map((congress) => {
          const open = openId === congress.id;
          return (
            <li key={congress.id} className="rounded-card border border-line bg-surface shadow-card">
              <button type="button" onClick={() => toggle(congress.id)} aria-expanded={open} className="flex w-full items-start gap-3 p-4 text-left">
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <b className="text-base text-ink">{congress.name}</b>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${congress.status === "abierto" ? "bg-success-soft text-success" : "bg-paper-2 text-muted"}`}>{congress.status === "abierto" ? "Abierto" : "Cerrado"}</span>
                  </span>
                  {dates(congress) && <span className="mt-0.5 block text-sm text-muted">{dates(congress)}</span>}
                  <span className="mt-2 grid grid-cols-3 gap-2 text-center text-sm">
                    <span className="rounded-control bg-paper p-2"><b className="block text-lg text-ink">{congress.taken}</b>llevados</span>
                    <span className="rounded-control bg-paper p-2"><b className="block text-lg text-ink">{congress.returned}</b>regresaron</span>
                    <span className="rounded-control bg-paper p-2"><b className="block text-lg text-ink">{congress.outstanding}</b>{congress.status === "cerrado" ? "vendidos" : "allá"}</span>
                  </span>
                </span>
                <ChevronDown size={20} aria-hidden="true" className={`mt-1 shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`} />
              </button>
              {open && (
                <div className="border-t border-line p-4">
                  {!detail ? <p className="text-sm text-muted">Cargando…</p> : detail.lines.length === 0 ? <p className="text-sm text-muted">Todavía no se ha llevado ningún libro a este congreso.</p> : (
                    <div className="-mx-4 overflow-x-auto px-4">
                      <table className="w-full min-w-[22rem] text-sm">
                        <thead><tr className="text-left text-xs uppercase tracking-wider text-muted"><th className="py-2 pr-2 font-semibold">Libro</th><th className="px-1 text-right font-semibold">Llev.</th><th className="px-1 text-right font-semibold">Reg.</th><th className="pl-1 text-right font-semibold">{detail.status === "cerrado" ? "Vend." : "Allá"}</th></tr></thead>
                        <tbody>{detail.lines.map((line) => <tr key={line.bookId} className="border-t border-line"><td className="py-2 pr-2 text-ink">{line.title}</td><td className="px-1 text-right tabular-nums">{line.taken}</td><td className="px-1 text-right tabular-nums">{line.returned}</td><td className="pl-1 text-right font-semibold tabular-nums">{line.outstanding}</td></tr>)}</tbody>
                      </table>
                    </div>
                  )}
                  <p className="mt-3 text-sm text-muted">Importe estimado de lo que no ha regresado: <b className="text-ink">{formatMXN(congress.outstandingValue)}</b> (a precio de cuando salió).</p>
                  {congress.status === "abierto" ? (
                    confirmClose === congress.id ? (
                      <div className="mt-4 rounded-control bg-warning-soft p-3 text-sm text-warning">
                        <p>Al cerrar, las <b>{congress.outstanding}</b> piezas que no regresaron quedarán como vendidas en el congreso. Ya no se podrán registrar salidas ni regresos (puedes reabrirlo).</p>
                        <div className="mt-3 flex gap-2">
                          <button type="button" disabled={busy} onClick={() => setStatus(congress.id, "close")} className="min-h-11 flex-1 rounded-control bg-ink px-3 font-semibold text-on-ink disabled:opacity-60">Sí, cerrar</button>
                          <button type="button" onClick={() => setConfirmClose(null)} className="min-h-11 rounded-control border border-line-strong/50 bg-white px-3 font-semibold text-ink">Cancelar</button>
                        </div>
                      </div>
                    ) : <button type="button" onClick={() => setConfirmClose(congress.id)} className="mt-4 min-h-11 w-full rounded-control border border-line-strong/50 bg-white font-semibold text-ink">Cerrar congreso</button>
                  ) : <button type="button" disabled={busy} onClick={() => setStatus(congress.id, "reopen")} className="mt-4 min-h-11 w-full rounded-control border border-line-strong/50 bg-white font-semibold text-ink disabled:opacity-60">Reabrir congreso</button>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
