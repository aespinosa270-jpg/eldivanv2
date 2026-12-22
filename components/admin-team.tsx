"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Copy, UserPlus, X } from "lucide-react";

type User = { id: string; username: string; name: string; createdAt: string; invitedBy?: string };
type Invite = { id: string; name: string; createdAt: string; expiresAt: number };
type Access = { users: User[]; invites: Invite[]; me?: string | null };

const date = (value: string | number) => new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeZone: "America/Mexico_City" }).format(new Date(value));

/** Sección «Administradores»: la ven todas las cuentas; todas son maestras y pueden invitar o quitar accesos. */
export default function AdminTeam() {
  const [access, setAccess] = useState<Access | null>(null);
  const [name, setName] = useState("");
  const [link, setLink] = useState<{ name: string; url: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    fetch("/api/admin/team", { cache: "no-store" }).then(async (response) => {
      const json = await response.json();
      if (!live) return;
      if (response.ok) setAccess(json); else setError(json.error || "No se pudieron cargar las cuentas.");
    }).catch(() => live && setError("No se pudieron cargar las cuentas."));
    return () => { live = false; };
  }, []);

  async function send(body: Record<string, string>) {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/admin/team", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "No se pudo guardar.");
      setAccess({ users: json.users, invites: json.invites, me: json.me });
      return json;
    } catch (cause) { setError(cause instanceof Error ? cause.message : "No se pudo guardar."); return null; }
    finally { setBusy(false); }
  }

  async function invite(event: React.FormEvent) {
    event.preventDefault();
    const json = await send({ action: "invite", name });
    if (json) { setLink({ name: json.invite.name, url: json.link }); setCopied(false); setName(""); }
  }
  async function copy() {
    if (!link) return;
    try { await navigator.clipboard.writeText(link.url); setCopied(true); } catch { setCopied(false); }
  }
  async function revoke(user: User) {
    if (!window.confirm(`¿Quitar el acceso de ${user.name} (${user.username})? Su sesión se cerrará de inmediato.`)) return;
    await send({ action: "revoke", id: user.id });
  }

  return <>
    <div className="admin-heading"><div><p className="admin-eyebrow">ACCESO AL PANEL</p><h1 className="editorial-serif">Administradores</h1><p className="admin-muted">Todas las cuentas son maestras: controlan y editan toda la tienda, y también pueden invitar a otras personas o quitar accesos. Cada quien entra con su propio usuario y contraseña.</p></div></div>
    {error && <p className="admin-error" role="alert">{error}</p>}

    <section className="admin-panel" style={{ marginBottom: 18 }}>
      <div className="admin-panel-title"><div><h2>Invitar a una persona</h2><p>Se genera un enlace de un solo uso que vence en 7 días. Envíaselo por WhatsApp o correo.</p></div><UserPlus size={18}/></div>
      <form onSubmit={invite} style={{ padding: 20, display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }} className="admin-form-grid">
        <label style={{ flex: "1 1 240px" }}>Nombre de la persona<input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required placeholder="Ej. Laura Méndez"/></label>
        <button className="admin-primary" disabled={busy || !name.trim()}>{busy ? "Creando…" : "Crear invitación"}</button>
      </form>
      {link && <div style={{ padding: "0 20px 20px" }}>
        <div className="admin-notice" role="status" style={{ margin: 0, flexWrap: "wrap" }}><CheckCircle2 size={16}/>Invitación para {link.name}. Copia el enlace ahora: por seguridad no se vuelve a mostrar.
          <button type="button" onClick={() => setLink(null)} aria-label="Cerrar"><X size={14}/></button></div>
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          <input readOnly value={link.url} onFocus={(e) => e.currentTarget.select()} aria-label="Enlace de invitación" style={{ flex: 1, minWidth: 0, fontSize: 11, padding: "8px 10px", border: "1px solid #ddd5c9", borderRadius: 5 }}/>
          <button type="button" className="admin-secondary" onClick={copy}><Copy size={14}/> {copied ? "Copiado" : "Copiar"}</button>
        </div>
      </div>}
    </section>

    <section className="admin-panel admin-table-panel" style={{ marginBottom: 18 }}>
      <div className="admin-panel-title"><div><h2>Cuentas activas</h2><p>Todas tienen control total. La cuenta principal (la de Vercel) no aparece aquí y no se puede quitar; nadie puede quitarse el acceso a sí mismo.</p></div></div>
      <table className="admin-table"><thead><tr><th>PERSONA</th><th>USUARIO</th><th>PERMISOS</th><th>DESDE</th><th/></tr></thead>
        <tbody>{access?.users.map((user) => <tr key={user.id}><td><b>{user.name}</b>{user.id === access.me && <small> (tú)</small>}</td><td>{user.username}</td><td><span className="admin-pill green"><i/> Cuenta maestra</span></td><td>{date(user.createdAt)}</td><td className="admin-actions">{user.id === access.me ? <small className="admin-muted">Tu cuenta</small> : <button disabled={busy} onClick={() => revoke(user)}>Quitar acceso</button>}</td></tr>)}</tbody></table>
      {access && !access.users.length && <p className="admin-empty">Todavía no hay cuentas invitadas.</p>}
      {!access && !error && <p className="admin-empty">Cargando…</p>}
    </section>

    {!!access?.invites.length && <section className="admin-panel admin-table-panel">
      <div className="admin-panel-title"><div><h2>Invitaciones pendientes</h2><p>Si alguien perdió su enlace, cancela la invitación y crea otra.</p></div></div>
      <table className="admin-table"><thead><tr><th>PARA</th><th>CREADA</th><th>VENCE</th><th/></tr></thead>
        <tbody>{access.invites.map((item) => <tr key={item.id}><td><b>{item.name}</b></td><td>{date(item.createdAt)}</td><td>{date(item.expiresAt)}</td><td className="admin-actions"><button disabled={busy} onClick={() => send({ action: "cancel", id: item.id })}>Cancelar</button></td></tr>)}</tbody></table>
    </section>}
  </>;
}
