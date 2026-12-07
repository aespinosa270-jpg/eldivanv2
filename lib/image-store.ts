import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { put } from "@vercel/blob";

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

/** Tipo real de la imagen por sus primeros bytes (no por la extensión). */
export function imageType(bytes: Uint8Array) {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "webp";
  return null;
}

/** Guarda la portada en Vercel Blob (producción) o en public/uploads (desarrollo) y devuelve su URL. */
export async function storeBookImage(bytes: Uint8Array, extension: "png" | "jpg" | "webp") {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const blob = await put(`books/${randomUUID()}.${extension}`, Buffer.from(bytes), { access: "public", addRandomSuffix: true, contentType: `image/${extension === "jpg" ? "jpeg" : extension}` });
    return blob.url;
  }
  if (process.env.VERCEL) throw new Error("Conecta Vercel Blob para guardar imágenes.");
  const directory = path.join(process.cwd(), "public", "uploads", "books");
  await mkdir(directory, { recursive: true });
  const name = `${randomUUID()}.${extension}`;
  await writeFile(path.join(directory, name), bytes, { flag: "wx" });
  return `/uploads/books/${name}`;
}

/** Hosts que nunca se consultan (la tienda solo descarga portadas de sitios públicos). */
const blockedHost = (host: string) => /^(localhost|.*\.local|.*\.internal|metadata\.google\.internal)$/i.test(host) || /^[\d.]+$/.test(host) || host.includes(":") || host.startsWith("[");

/**
 * Descarga una portada desde un enlace público (https, máx. 4 MB, JPG/PNG/WebP, 15 s) siguiendo hasta 3 redirecciones,
 * cada una revisada. Devuelve los bytes o un motivo legible.
 */
export async function downloadImage(url: string): Promise<{ ok: true; bytes: Uint8Array; extension: "png" | "jpg" | "webp" } | { ok: false; reason: string }> {
  let current = url;
  for (let hop = 0; hop < 4; hop += 1) {
    let parsed: URL;
    try { parsed = new URL(current); } catch { return { ok: false, reason: "enlace no válido" }; }
    if (parsed.protocol !== "https:" || blockedHost(parsed.hostname)) return { ok: false, reason: "solo se aceptan enlaces https públicos" };
    let response: Response;
    try { response = await fetch(parsed, { redirect: "manual", signal: AbortSignal.timeout(15000), headers: { accept: "image/*" } }); }
    catch { return { ok: false, reason: "no respondió" }; }
    if (response.status >= 300 && response.status < 400 && response.headers.get("location")) { current = new URL(response.headers.get("location")!, parsed).toString(); continue; }
    if (!response.ok || !response.body) return { ok: false, reason: `respondió ${response.status}` };
    if (Number(response.headers.get("content-length") || 0) > MAX_IMAGE_BYTES) return { ok: false, reason: "pesa más de 4 MB" };
    const reader = response.body.getReader(); const chunks: Uint8Array[] = []; let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_IMAGE_BYTES) { await reader.cancel(); return { ok: false, reason: "pesa más de 4 MB" }; }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size); let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    const extension = imageType(bytes);
    return extension ? { ok: true, bytes, extension } : { ok: false, reason: "no es una imagen JPG, PNG o WebP (¿el enlace es público?)" };
  }
  return { ok: false, reason: "demasiadas redirecciones" };
}
