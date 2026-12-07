import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { imageType, storeBookImage } from "@/lib/image-store";

export const runtime = "nodejs";

const MAX_FILE_SIZE = 4 * 1024 * 1024;
const MAX_FILES = 1;

export async function POST(request: Request) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  try {
    const form = await request.formData();
    const files = form.getAll("files").filter((entry): entry is File => entry instanceof File);
    if (!files.length || files.length > MAX_FILES) return NextResponse.json({ error: "Sube una imagen por vez." }, { status: 400 });
    if (process.env.VERCEL && !process.env.BLOB_READ_WRITE_TOKEN) return NextResponse.json({ error: "Conecta Vercel Blob para subir imágenes." }, { status: 503 });

    const urls: string[] = [];

    for (const file of files) {
      if (file.size < 1 || file.size > MAX_FILE_SIZE) return NextResponse.json({ error: "Cada imagen debe pesar menos de 4 MB." }, { status: 400 });
      const bytes = new Uint8Array(await file.arrayBuffer());
      const extension = imageType(bytes);
      if (!extension) return NextResponse.json({ error: "Usa imágenes JPG, PNG o WebP válidas." }, { status: 400 });
      urls.push(await storeBookImage(bytes, extension));
    }

    return NextResponse.json({ urls });
  } catch {
    return NextResponse.json({ error: "No se pudieron subir las imágenes." }, { status: 500 });
  }
}
