import { defineConfig } from "vitest/config";

// Pruebas de punta a punta: corren contra un servidor en marcha (E2E_BASE_URL); no forman parte de `npm test`.
export default defineConfig({ test: { include: ["e2e/**/*.test.ts"], environment: "node", testTimeout: 30000 } });
