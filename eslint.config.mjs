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
  {
    // CLAUDE.md §5: todo acesso à Anthropic passa por lib/ai/client.ts.
    ignores: ["lib/ai/client.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@anthropic-ai/*"],
              message: "Use lib/ai (só lib/ai/client.ts importa o SDK da Anthropic).",
            },
          ],
        },
      ],
    },
  },
  // Desliga regras de estilo que conflitam com o Prettier (deve vir por último).
  prettier,
  globalIgnores([".next/**", "out/**", "build/**", "coverage/**", "next-env.d.ts", "docs/**", "agent/dist/**"]),
]);

export default eslintConfig;
