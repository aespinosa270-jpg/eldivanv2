import "server-only";

import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getCustomerAuth } from "@/lib/admin-data";

const COOKIE = "eldivan_customer";
const AGE = 60 * 60 * 24 * 14;
function secret() {
  const value = process.env.ADMIN_SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("Configura ADMIN_SESSION_SECRET para habilitar las sesiones.");
  return value;
}
function safeEqual(a: Buffer, b: Buffer) { return a.length === b.length && timingSafeEqual(a, b); }
function sign(payload: string) { return createHmac("sha256", secret()).update(payload).digest("base64url"); }
export function hashCustomerPassword(password: string) {
  const salt = randomBytes(16).toString("base64url");
  return `${salt}.${scryptSync(password, salt, 64).toString("base64url")}`;
}
export function verifyCustomerPassword(password: string, hash: string) {
  const [salt, expected] = hash.split(".");
  if (!salt || !expected) return false;
  try { return safeEqual(scryptSync(password, salt, 64), Buffer.from(expected, "base64url")); } catch { return false; }
}
// A session token carries the account email and a short fingerprint of the current password hash,
// so changing or resetting the password immediately signs out every other device.
const fingerprint = (passwordHash: string) => createHash("sha256").update(passwordHash).digest("hex").slice(0, 16);
export function createCustomerSession(email: string, passwordHash: string) {
  const payload = `${Buffer.from(email).toString("base64url")}:${Math.floor(Date.now() / 1000) + AGE}:${fingerprint(passwordHash)}`;
  return `${payload}.${sign(payload)}`;
}
export function readCustomerSession(token?: string) {
  if (!token) return null;
  const split = token.lastIndexOf(".");
  if (split < 1) return null;
  const payload = token.slice(0, split);
  const [encoded, expires, pv] = payload.split(":");
  try {
    if (!encoded || !pv || Number(expires) <= Math.floor(Date.now() / 1000) || !safeEqual(Buffer.from(token.slice(split + 1)), Buffer.from(sign(payload)))) return null;
    return { email: Buffer.from(encoded, "base64url").toString(), pv };
  } catch { return null; }
}
export async function getSignedInCustomer() {
  const jar = await cookies();
  const session = readCustomerSession(jar.get(COOKIE)?.value);
  if (!session) return null;
  const account = await getCustomerAuth(session.email);
  return account && account.passwordHash && fingerprint(account.passwordHash) === session.pv ? account : null;
}
export const customerCookieName = COOKIE;
export const customerSessionMaxAge = AGE;
