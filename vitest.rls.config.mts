import { defineConfig } from "vitest/config";

// Testes de RLS: precisam de um Postgres (RLS_TEST_DATABASE_URL). Rodam em série.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["tests/rls/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
