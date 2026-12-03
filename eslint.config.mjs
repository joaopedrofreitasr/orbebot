import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // CLAUDE.md: sem `any` (use `unknown` + Zod).
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
  // Desliga regras de estilo que conflitam com o Prettier (deve vir por último).
  prettier,
  globalIgnores([".next/**", "out/**", "build/**", "coverage/**", "next-env.d.ts", "docs/**"]),
]);

export default eslintConfig;
