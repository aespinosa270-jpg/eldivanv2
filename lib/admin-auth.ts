import "server-only";

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { findAdminUserByUsername, getAdminUser } from "@/lib/admin-data";
import { verifyCustomerPassword } from "@/lib/customer-auth";

const COOKIE_NAME = "eldivan_admin";
const SESSION_AGE = 60 * 60 * 8;

/**
 * Quién usa el panel.
 * - owner: la dueña, con ADMIN_USERNAME / ADMIN_PASSWORD de Vercel. No se puede quitar desde el panel.
 * - admin: una persona invitada desde el panel (Administradores). Es cuenta maestra: controla y edita todo,
 *   incluso invitar o quitar a otras cuentas (menos a sí misma y a la cuenta principal).
 */
export type AdminIdentity = { role: "owner"; name: string; username: string } | { role: "admin"; id: string; name: string; username: string };

function secret() {
  const value = process.env.ADMIN_SESSION_SECRET;
  if (!value || value.length < 32) {
    throw new Error("ADMIN_SESSION_SECRET debe tener al menos 32 caracteres.");
  }
  return value;
}

function sign(payload: string) {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

// La sesión de una cuenta invitada lleva una huella del hash de su contraseña: si se borra la cuenta
// o cambia la contraseña, las sesiones abiertas dejan de valer de inmediato.
const fingerprint = (passwordHash: string) => createHash("sha256").update(passwordHash).digest("hex").slice(0, 16);
const DUMMY_HASH = "c2FsdC1maWpvLXBhcmEtdGllbXBv.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const ownerIdentity = (): AdminIdentity => ({ role: "owner", name: "Administración", username: process.env.ADMIN_USERNAME || "" });

export function verifyAdminCredentials(username: string, password: string) {
  const expectedUser = process.env.ADMIN_USERNAME;
  const expectedPassword = process.env.ADMIN_PASSWORD;
  if (!expectedUser || !expectedPassword || expectedPassword.length < 8) return false;
  return safeEqual(username, expectedUser) && safeEqual(password, expectedPassword);
}

/** La dueña primero; si no coincide, una cuenta invitada. Devuelve el token de sesión, o null. */
export async function adminLogin(username: string, password: string): Promise<string | null> {
  if (verifyAdminCredentials(username, password)) return createAdminSession();
  const user = await findAdminUserByUsername(username);
  // Sin cuenta se calcula igual un hash, para que el tiempo de respuesta no delate qué usuarios existen.
  if (!user) { verifyCustomerPassword(password, DUMMY_HASH); return null; }
  if (!verifyCustomerPassword(password, user.passwordHash)) return null;
  return createAdminSession({ id: user.id, passwordHash: user.passwordHash });
}

export function createAdminSession(user?: { id: string; passwordHash: string }) {
  const expires = Math.floor(Date.now() / 1000) + SESSION_AGE;
  const payload = user ? `admin:${expires}:${Buffer.from(user.id).toString("base64url")}:${fingerprint(user.passwordHash)}` : `admin:${expires}`;
  return `${payload}.${sign(payload)}`;
}

/** Revisa firma y vencimiento. Para cuentas invitadas devuelve el id y la huella, que hay que comprobar contra la base. */
function readAdminSession(token?: string): null | { kind: "owner" } | { kind: "user"; id: string; pv: string } {
  if (!token) return null;
  const separator = token.lastIndexOf(".");
  if (separator < 1) return null;
  const payload = token.slice(0, separator);
  const signature = token.slice(separator + 1);
  const [role, expires, encodedId, pv, ...rest] = payload.split(":");
  if (role !== "admin" || rest.length || !(Number(expires) > Math.floor(Date.now() / 1000)) || !safeEqual(signature, sign(payload))) return null;
  if (encodedId === undefined && pv === undefined) return { kind: "owner" };
  if (!encodedId || !pv) return null;
  return { kind: "user", id: Buffer.from(encodedId, "base64url").toString(), pv };
}

export async function getAdminIdentity(): Promise<AdminIdentity | null> {
  const jar = await cookies();
  const session = readAdminSession(jar.get(COOKIE_NAME)?.value);
  if (!session) return null;
  if (session.kind === "owner") return ownerIdentity();
  const user = await getAdminUser(session.id);
  if (!user || fingerprint(user.passwordHash) !== session.pv) return null;
  return { role: "admin", id: user.id, name: user.name, username: user.username };
}

export async function hasAdminSession() {
  return Boolean(await getAdminIdentity());
}

export const adminCookieName = COOKIE_NAME;
export const adminSessionMaxAge = SESSION_AGE;
