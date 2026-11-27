import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { hitRateLimit } from "@/lib/admin-data";

export function clientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "unknown";
}

/**
 * Returns true when the caller has exceeded `limit` hits in `windowSeconds`.
 * Fails open: a storage hiccup must not lock customers out of the shop.
 */
export async function isRateLimited(request: Request, scope: string, limit: number, windowSeconds: number, extraKey = "") {
  try {
    const key = `${scope}:${clientIp(request)}${extraKey ? `:${extraKey}` : ""}`;
    return (await hitRateLimit(key, windowSeconds)) > limit;
  } catch (error) {
    console.error("[rate-limit]", error);
    return false;
  }
}

function secret() {
  const value = process.env.ADMIN_SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("ADMIN_SESSION_SECRET debe tener al menos 32 caracteres.");
  return value;
}
const mac = (purpose: string, value: string) => createHmac("sha256", secret()).update(`${purpose}:${value}`).digest("base64url");
export function signToken(purpose: string, value: string) { return mac(purpose, value); }
export function verifyToken(purpose: string, value: string, token: string) {
  const expected = Buffer.from(mac(purpose, value)); const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
export const isEmail = (value: string) => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
