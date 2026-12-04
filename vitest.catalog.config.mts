import { defineConfig } from "vitest/config";

// Montagem do catálogo de aulas (scripts/catalog). Roda no GitHub Actions,
// com a API de verdade: não faz parte de `npm test`.
export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: { "server-only": new URL("./tests/stubs/server-only.ts", import.meta.url).pathname },
  },
  test: {
    environment: "node",
    include: ["scripts/catalog/**/*.catalog.ts"],
    testTimeout: 3 * 60 * 60 * 1000,
  },
});
