import { after, NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { deleteBook, saveBook } from "@/lib/admin-data";
import { notifyRestocks } from "@/lib/order-flow";
import { scheduleMlSync } from "@/lib/mercadolibre";

export async function POST(request: Request) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  try {
    const body = await request.json();
    // Autor, editorial y descripción son opcionales (los libros importados pueden llegar sin ellos).
    const required = ["title", "slug"];
    const optionalText = ["author", "publisher", "description"];
    if (required.some((key) => typeof body[key] !== "string" || !body[key].trim()) || optionalText.some((key) => body[key] !== undefined && typeof body[key] !== "string") || !Number.isFinite(Number(body.price)) || !Number.isFinite(Number(body.year)) || !Number.isFinite(Number(body.stock)) || Number(body.stock) < 0) {
      return NextResponse.json({ error: "Revisa los campos obligatorios y el precio/año." }, { status: 400 });
    }
    if (Number(body.price) <= 0 || Number(body.price) > 100000 || Number(body.stock) > 100000 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(body.slug.trim())) {
      return NextResponse.json({ error: "El precio debe ser mayor a 0 y el enlace solo puede llevar minúsculas, números y guiones." }, { status: 400 });
    }
    const validImage = (value: unknown) => {
      if (value === undefined || value === "") return true;
      if (typeof value !== "string") return false;
      if (/^\/uploads\/books\/[0-9a-f-]+\.(?:jpg|png|webp)$/.test(value)) return true;
      try { const imageUrl = new URL(value); // Vercel Blob (subidas del admin) o las fotos de Mercado Libre de los libros importados.
        return imageUrl.protocol === "https:" && (/^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/i.test(imageUrl.hostname) || /^[a-z0-9-]+\.mlstatic\.com$/i.test(imageUrl.hostname)); }
      catch { return false; }
    };
    if (!validImage(body.coverImage) || !Array.isArray(body.productImages ?? []) || (body.productImages ?? []).length > 4 || !(body.productImages ?? []).every(validImage)) {
      return NextResponse.json({ error: "Revisa las imágenes de portada y producto." }, { status: 400 });
    }
    // Ficha técnica opcional: páginas, ISBN e idioma.
    const pages = body.pages === undefined || body.pages === null || body.pages === "" ? undefined : Number(body.pages);
    const isbn = typeof body.isbn === "string" ? body.isbn.trim() : "";
    const language = typeof body.language === "string" ? body.language.trim() : "";
    if ((pages !== undefined && (!Number.isInteger(pages) || pages < 1 || pages > 10000)) || (isbn && !/^(?:[0-9][0-9 -]{8,15}[0-9Xx])$/.test(isbn)) || language.length > 40) {
      return NextResponse.json({ error: "Revisa la ficha técnica: páginas (1 a 10000), ISBN de 10 o 13 dígitos e idioma." }, { status: 400 });
    }
    // Peso (kg) y medidas (cm) opcionales para cotizar el envío con datos reales.
    const measure = (value: unknown) => value === undefined || value === null || value === "" ? undefined : Number(value);
    const dims = { weightKg: measure(body.weightKg), lengthCm: measure(body.lengthCm), widthCm: measure(body.widthCm), heightCm: measure(body.heightCm) };
    const limits = { weightKg: 20, lengthCm: 100, widthCm: 100, heightCm: 50 };
    if (Object.entries(dims).some(([key, value]) => value !== undefined && (!Number.isFinite(value) || value <= 0 || value > limits[key as keyof typeof limits]))) {
      return NextResponse.json({ error: "Revisa peso (hasta 20 kg) y medidas (cm) del libro." }, { status: 400 });
    }
    const book = await saveBook({
      ...Object.fromEntries(Object.entries(dims).filter(([, value]) => value !== undefined)),
      ...(body.id ? { id: String(body.id) } : {}), title: body.title.trim(), slug: body.slug.trim(), author: (body.author ?? "").trim(), publisher: (body.publisher ?? "").trim(), description: (body.description ?? "").trim(),
      ...(typeof body.isbn === "string" ? { isbn: body.isbn.trim().slice(0, 20) } : {}), ...(typeof body.mlItemId === "string" ? { mlItemId: body.mlItemId.trim().slice(0, 30) } : {}),
      price: Number(body.price), year: Number(body.year), stock: Math.floor(Number(body.stock)), available: Number(body.stock) > 0, isNew: Boolean(body.isNew), featured: Boolean(body.featured), mexicanAuthor: Boolean(body.mexicanAuthor), onDemand: Boolean(body.onDemand),
      ...(pages ? { pages } : {}), ...(isbn ? { isbn } : {}), ...(language ? { language } : {}),
      ...(body.coverImage ? { coverImage: body.coverImage } : {}), productImages: (body.productImages ?? []).filter((value: unknown): value is string => typeof value === "string"),
      lifeStages: Array.isArray(body.lifeStages) ? body.lifeStages : [], clinicalTopics: Array.isArray(body.clinicalTopics) ? body.clinicalTopics : [], theoreticalOrientations: Array.isArray(body.theoreticalOrientations) ? body.theoreticalOrientations : [],
    });
    after(() => notifyRestocks().catch((error) => console.error("[reposición]", error)));
    scheduleMlSync();
    return NextResponse.json({ book });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error && (error.message.startsWith("Ya existe") || error.message.startsWith("Esa publicación")) ? error.message : "No se pudo guardar la ficha." }, { status: error instanceof Error && (error.message.startsWith("Ya existe") || error.message.startsWith("Esa publicación")) ? 409 : 500 });
  }
}

export async function DELETE(request: Request) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Falta el id del libro." }, { status: 400 });
  try { await deleteBook(id); return NextResponse.json({ ok: true }); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "No se pudo eliminar." }, { status: 409 }); }
}
