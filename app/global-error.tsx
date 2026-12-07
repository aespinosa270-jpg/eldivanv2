"use client";

/** Falla en el layout raíz: reemplaza todo el documento, así que no hay estilos globales y van en línea. */
export default function GlobalError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <html lang="es-MX">
      <body style={{ margin: 0, minHeight: "100dvh", display: "grid", placeItems: "center", padding: "1.5rem", background: "#f7f3ec", color: "#1d2d4c", fontFamily: "Georgia, 'Times New Roman', serif", textAlign: "center" }}>
        <title>Algo salió mal | El Diván</title>
        <main style={{ maxWidth: "28rem" }}>
          <p style={{ margin: 0, font: "600 0.75rem/1 system-ui, sans-serif", letterSpacing: "0.16em", textTransform: "uppercase", color: "#9e2f1d" }}>El Diván · Mundo Psicoanalítico</p>
          <h1 style={{ margin: "0.75rem 0", fontSize: "2rem", fontWeight: 400 }}>No pudimos cargar la tienda</h1>
          <p style={{ margin: "0 0 1.5rem", font: "1rem/1.5 system-ui, sans-serif", color: "#5d6575" }}>Puede ser un problema de conexión. Tu carrito sigue guardado en este dispositivo.</p>
          <button type="button" onClick={() => retry()} style={{ minHeight: "2.75rem", padding: "0 1.25rem", border: 0, borderRadius: "0.5rem", background: "#1d2d4c", color: "#fff", font: "600 1rem system-ui, sans-serif", cursor: "pointer" }}>Intentar de nuevo</button>
        </main>
      </body>
    </html>
  );
}
