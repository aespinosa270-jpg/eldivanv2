import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname), "server-only": path.resolve(__dirname, "tests/server-only-stub.ts") } },
  // Cada archivo arranca su propio Postgres en memoria (PGlite); con toda la suite en paralelo el primero puede tardar más de 5 s.
  test: { include: ["tests/**/*.test.ts"], environment: "node", testTimeout: 20000 },
});
