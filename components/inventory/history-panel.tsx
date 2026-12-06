"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { kindLabel, type CongressSummary, type InventoryMove } from "@/lib/inventory";

const PAGE = 50;
const when = (iso: string) => new Date(iso).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Mexico_City" });
const sign: Record<InventoryMove["kind"], string> = { entrada: "+", salida_congreso: "−", regreso_congreso: "+" };

/** Historial de movimientos del inventario, con filtro por congreso y descarga en CSV. */
export default function HistoryPanel({ congresses, onSessionExpired }: { congresses: CongressSummary[]; onSessionExpired: () => void }) {
  const [congressId, setCongressId] = useState("");
  const [moves, setMoves] = useState<InventoryMove[]>([]);
  const [state, setState] = useState<"cargando" | "listo" | "error">("cargando");
  const [more, setMore] = useState(false);

  // Sin setState antes del primer await: se llama desde un efecto al cambiar el filtro.
  const load = useCallback(async (before?: string) => {
    const params = new URLSearchParams({ limit: String(PAGE) });
    if (congressId) params.set("congressId", congressId);
    if (before) params.set("before", before);
    try {
      const response = await fetch(`/api/admin/inventory/moves?${params}`, { cache: "no-store" });
      if (response.status === 401) { onSessionExpired(); return; }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      const page = data.moves as InventoryMove[];
      setMoves((current) => (before ? [...current, ...page] : page));
      setMore(page.length === PAGE);
      setState("listo");
    } catch { setState("error"); }
  }, [congressId, onSessionExpired]);

  useEffect(() => {
    let cancelled = false;
    void (async () => { await Promise.resolve(); if (!cancelled) await load(); })();
    return () => { cancelled = true; };
  }, [load]);

  const csvHref = `/api/admin/inventory/moves?format=csv${congressId ? `&congressId=${encodeURIComponent(congressId)}` : ""}`;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1 text-sm font-medium text-ink">Mostrar
          <select value={congressId} onChange={(event) => setCongressId(event.target.value)} className="mt-1 min-h-12 w-full rounded-control border border-line-strong/50 bg-white px-3 text-base text-ink">
            <option value="">Todos los movimientos</option>
            {congresses.map((congress) => <option key={congress.id} value={congress.id}>{congress.name}</option>)}
          </select>
        </label>
        <button type="button" onClick={() => { setState("cargando"); void load(); }} aria-label="Actualizar" className="grid size-12 place-items-center rounded-control border border-line-strong/50 bg-white text-ink"><RefreshCw size={18} aria-hidden="true" /></button>
        <a href={csvHref} className="flex min-h-12 items-center gap-2 rounded-control bg-ink px-4 font-semibold text-on-ink"><Download size={18} aria-hidden="true" /> CSV</a>
      </div>

      {state === "error" && <p role="alert" className="rounded-control bg-danger-soft p-3 text-sm text-danger">No se pudo cargar el historial. Revisa la conexión.</p>}
      {state === "listo" && moves.length === 0 && <p className="rounded-card border border-line bg-surface p-5 text-center text-muted">Aún no hay movimientos.</p>}

      <ol className="grid gap-2">
        {moves.map((move) => (
          <li key={move.id} className="flex items-start gap-3 rounded-control border border-line bg-surface p-3">
            <span className={`grid size-10 shrink-0 place-items-center rounded-full text-base font-bold tabular-nums ${move.kind === "salida_congreso" ? "bg-warning-soft text-warning" : "bg-success-soft text-success"}`}>{sign[move.kind]}{move.quantity}</span>
            <span className="min-w-0 flex-1 text-sm">
              <b className="block truncate text-ink">{move.title}</b>
              <span className="text-muted">{kindLabel[move.kind]}{move.congressName ? ` · ${move.congressName}` : ""} · quedan {move.stockAfter}</span>
              <span className="block text-xs text-muted">{when(move.at)}{move.actor ? ` · ${move.actor}` : ""}</span>
            </span>
          </li>
        ))}
      </ol>
      {more && <button type="button" disabled={state === "cargando"} onClick={() => { setState("cargando"); void load(moves.at(-1)?.id); }} className="min-h-12 rounded-control border border-line-strong/50 bg-white font-semibold text-ink disabled:opacity-60">{state === "cargando" ? "Cargando…" : "Ver anteriores"}</button>}
    </div>
  );
}
