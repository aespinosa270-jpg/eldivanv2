import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "El Diván, Mundo Psicoanalítico: librería especializada en psicoanálisis";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Imagen para compartir en redes (páginas sin imagen propia; las fichas de libro usan su portada). */
export default async function OpenGraphImage() {
  const logo = `data:image/png;base64,${(await readFile(join(process.cwd(), "public/logo-el-divan.png"))).toString("base64")}`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "#1d2d4c", color: "#f7f3ec" }}>
        <img src={logo} width={651} height={217} alt="" />
        <div style={{ marginTop: 40, width: 120, height: 2, background: "#b08a4a" }} />
        <div style={{ marginTop: 36, fontSize: 40, letterSpacing: 1 }}>Librería especializada en psicoanálisis</div>
        <div style={{ marginTop: 14, fontSize: 26, color: "#d8c9b3" }}>Envíos a todo México</div>
      </div>
    ),
    size,
  );
}
